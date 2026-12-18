<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplication;
use App\Models\Customer;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class B2BWholesaleApplicationService
{
    public function __construct(
        private readonly B2BWholesaleSettingsService $settings,
        private readonly B2BWholesaleApplicationDocumentService $documents,
    ) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 5), 100);

        return B2BWholesaleApplication::query()
            ->with(['customer', 'requestedGroup', 'approvedProfile.customer', 'documents'])
            ->when($search !== '', function (Builder $query) use ($search): void {
                $query->where(function (Builder $fields) use ($search): void {
                    $fields->where('application_number', 'like', "%{$search}%")
                        ->orWhere('company_name', 'like', "%{$search}%")
                        ->orWhereHas('customer', fn (Builder $customer) => $customer
                            ->where('name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%")
                            ->orWhere('phone', 'like', "%{$search}%"));
                });
            })
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['requested_group_id'] ?? null), fn (Builder $query) => $query->where('requested_group_id', $filters['requested_group_id']))
            ->latest('submitted_at')
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function options(): array
    {
        return [
            'enabled' => (bool) $this->settings->value('applications.enabled', true),
            'require_documents' => (bool) $this->settings->value('applications.require_documents', false),
            'groups' => B2BCustomerGroup::query()->where('status', 'active')->orderBy('sort_order')->get(['id', 'name', 'slug']),
            'statuses' => $this->statuses(),
            'business_types' => $this->businessTypes(),
            'counts' => B2BWholesaleApplication::query()
                ->selectRaw('status, count(*) as aggregate')
                ->groupBy('status')
                ->pluck('aggregate', 'status'),
        ];
    }

    public function currentFor(Customer $customer): ?B2BWholesaleApplication
    {
        return B2BWholesaleApplication::query()
            ->with(['requestedGroup', 'approvedProfile.customer', 'documents'])
            ->where('customer_id', $customer->id)
            ->latest('submitted_at')
            ->latest('id')
            ->first();
    }

    public function submit(Customer $customer, array $data, array $files = []): B2BWholesaleApplication
    {
        abort_unless((bool) $this->settings->value('applications.enabled', true), 404);

        $profile = B2BCustomerProfile::query()->where('customer_id', $customer->id)->where('status', 'active')->first();
        if ($profile) {
            throw ValidationException::withMessages(['application' => ['Your wholesale account is already active.']]);
        }

        $hasExistingDocuments = B2BWholesaleApplication::query()
            ->where('customer_id', $customer->id)
            ->whereIn('status', B2BWholesaleApplication::ACTIVE_STATUSES)
            ->whereHas('documents')
            ->exists();
        if ($this->settings->value('applications.require_documents', false) && empty($files) && ! $hasExistingDocuments) {
            throw ValidationException::withMessages(['documents' => ['Attach at least one business document.']]);
        }

        $application = DB::transaction(function () use ($customer, $data): B2BWholesaleApplication {
            $active = B2BWholesaleApplication::query()
                ->where('customer_id', $customer->id)
                ->whereIn('status', B2BWholesaleApplication::ACTIVE_STATUSES)
                ->lockForUpdate()
                ->first();

            if (! $active) {
                $previousRejected = B2BWholesaleApplication::query()
                    ->where('customer_id', $customer->id)
                    ->where('status', 'rejected')
                    ->exists();
                if ($previousRejected && ! $this->settings->value('applications.allow_reapplication', true)) {
                    throw ValidationException::withMessages(['application' => ['A new application is not currently allowed for this account.']]);
                }
            }

            $application = $active ?: new B2BWholesaleApplication([
                'application_number' => $this->applicationNumber(),
                'customer_id' => $customer->id,
            ]);
            $application->fill($this->applicationData($data));
            $application->status = 'pending';
            $application->submitted_at = now();
            $application->reviewed_at = null;
            $application->reviewed_by = null;
            $application->review_note = null;
            $application->save();

            return $application;
        });

        foreach ($files as $index => $file) {
            if ($file instanceof UploadedFile) {
                $type = (string) ($data['document_types'][$index] ?? 'business_document');
                $this->documents->store($application, $file, $type);
            }
        }

        return $this->load($application);
    }

    public function review(B2BWholesaleApplication $application, array $data, ?User $actor): B2BWholesaleApplication
    {
        return DB::transaction(function () use ($application, $data, $actor): B2BWholesaleApplication {
            $application = B2BWholesaleApplication::query()->lockForUpdate()->findOrFail($application->id);
            if (in_array($application->status, ['approved', 'withdrawn'], true)) {
                throw ValidationException::withMessages(['status' => ['This application can no longer be reviewed.']]);
            }

            $status = $data['status'];
            $application->forceFill([
                'status' => $status,
                'requested_group_id' => $data['customer_group_id'] ?? $application->requested_group_id,
                'review_note' => $data['review_note'] ?? null,
                'reviewed_at' => now(),
                'reviewed_by' => $actor?->id,
            ]);

            if ($status === 'approved') {
                $application->approved_profile_id = $this->approveCustomer($application, (int) $data['customer_group_id'], $actor)->id;
            }

            $application->save();

            return $this->load($application);
        });
    }

    public function withdraw(B2BWholesaleApplication $application, Customer $customer): B2BWholesaleApplication
    {
        abort_unless($application->customer_id === $customer->id, 403);
        if (! in_array($application->status, B2BWholesaleApplication::ACTIVE_STATUSES, true)) {
            throw ValidationException::withMessages(['application' => ['Only an active application can be withdrawn.']]);
        }

        $application->update(['status' => 'withdrawn', 'reviewed_at' => now()]);

        return $this->load($application->refresh());
    }

    public function load(B2BWholesaleApplication $application): B2BWholesaleApplication
    {
        return $application->load(['customer', 'requestedGroup', 'approvedProfile.customerGroup', 'documents', 'reviewer']);
    }

    public function statuses(): array
    {
        return collect([
            'pending' => 'Pending review',
            'in_review' => 'In review',
            'information_required' => 'Information required',
            'approved' => 'Approved',
            'rejected' => 'Rejected',
            'withdrawn' => 'Withdrawn',
        ])->map(fn (string $label, string $value) => compact('value', 'label'))->values()->all();
    }

    public function businessTypes(): array
    {
        return collect([
            'retailer' => 'Retailer',
            'dealer' => 'Dealer',
            'distributor' => 'Distributor',
            'wholesaler' => 'Wholesaler',
            'manufacturer' => 'Manufacturer',
            'other' => 'Other business',
        ])->map(fn (string $label, string $value) => compact('value', 'label'))->values()->all();
    }

    private function approveCustomer(B2BWholesaleApplication $application, int $groupId, ?User $actor): B2BCustomerProfile
    {
        $customer = Customer::query()->lockForUpdate()->findOrFail($application->customer_id);
        $customer->forceFill(array_filter([
            'company_name' => $application->company_name,
            'company_registration_no' => $application->company_registration_no,
            'trade_license_no' => $application->trade_license_no,
            'tax_no' => $application->tax_no,
            'website' => $application->website,
            'present_country_id' => $application->country_id,
            'present_country' => $application->country,
            'present_state' => $application->state,
            'present_city' => $application->city,
            'present_address' => $application->address,
            'updated_by' => $actor?->id,
        ], fn ($value) => filled($value)))->save();

        $profile = B2BCustomerProfile::withTrashed()->firstOrNew(['customer_id' => $customer->id]);
        $profile->forceFill([
            'customer_group_id' => $groupId,
            'status' => 'active',
            'approved_at' => now(),
            'approved_by' => $actor?->id,
            'created_by' => $profile->created_by ?: $actor?->id,
            'updated_by' => $actor?->id,
            'deleted_at' => null,
        ])->save();

        return $profile;
    }

    private function applicationData(array $data): array
    {
        return collect($data)->only([
            'company_name', 'business_type', 'company_registration_no', 'trade_license_no',
            'tax_no', 'website', 'country_id', 'country', 'state', 'city', 'address',
            'expected_monthly_purchase', 'business_details', 'requested_group_id',
        ])->all();
    }

    private function applicationNumber(): string
    {
        do {
            $number = 'WA-'.now()->format('Ymd').'-'.Str::upper(Str::random(6));
        } while (B2BWholesaleApplication::withTrashed()->where('application_number', $number)->exists());

        return $number;
    }
}
