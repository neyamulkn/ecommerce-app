<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use Addons\EcommerceB2BWholesale\Models\B2BPaymentTerm;
use App\Models\Customer;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class B2BCustomerService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 5), 100);

        return B2BCustomerProfile::query()
            ->with(['customer', 'customerGroup', 'paymentTerm'])
            ->when($search !== '', function (Builder $query) use ($search): void {
                $query->whereHas('customer', function (Builder $customer) use ($search): void {
                    $customer->where(function (Builder $fields) use ($search): void {
                        $fields->where('name', 'like', "%{$search}%")
                            ->orWhere('company_name', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%")
                            ->orWhere('phone', 'like', "%{$search}%")
                            ->orWhere('customer_code', 'like', "%{$search}%");
                    });
                });
            })
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['customer_group_id'] ?? null), fn (Builder $query) => $query->where('customer_group_id', $filters['customer_group_id']))
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function options(): array
    {
        return [
            'groups' => B2BCustomerGroup::query()->where('status', 'active')->orderBy('sort_order')->get(['id', 'name', 'slug']),
            'payment_terms' => B2BPaymentTerm::query()->where('status', 'active')->orderBy('sort_order')->get(['id', 'name', 'slug', 'due_days']),
            'statuses' => [
                ['value' => 'active', 'label' => 'Active'],
                ['value' => 'pending', 'label' => 'Pending approval'],
                ['value' => 'hold', 'label' => 'On hold'],
            ],
        ];
    }

    public function productPricingOptions(): array
    {
        return [
            'groups' => B2BCustomerGroup::query()
                ->where('status', 'active')
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'name']),
            'customers' => B2BCustomerProfile::query()
                ->with('customer:id,name,company_name,phone')
                ->where('status', 'active')
                ->latest('id')
                ->limit(100)
                ->get(['id', 'customer_id']),
        ];
    }

    public function create(array $data, ?User $actor): B2BCustomerProfile
    {
        return DB::transaction(function () use ($data, $actor): B2BCustomerProfile {
            $customer = Customer::query()->findOrFail($data['customer_id']);
            $existing = B2BCustomerProfile::withTrashed()->where('customer_id', $customer->id)->first();

            if ($existing && ! $existing->trashed()) {
                throw ValidationException::withMessages(['customer_id' => ['This customer already has a B2B profile.']]);
            }

            $customer->update(['company_name' => $data['company_name'], 'updated_by' => $actor?->id]);
            $profile = $existing ?: new B2BCustomerProfile(['customer_id' => $customer->id]);
            $profile->fill($this->profileData($data, $actor, true));
            $profile->deleted_at = null;
            $profile->save();

            return $this->load($profile);
        });
    }

    public function update(B2BCustomerProfile $profile, array $data, ?User $actor): B2BCustomerProfile
    {
        return DB::transaction(function () use ($profile, $data, $actor): B2BCustomerProfile {
            $profile->customer->update(['company_name' => $data['company_name'], 'updated_by' => $actor?->id]);
            $profile->update($this->profileData($data, $actor));

            return $this->load($profile->refresh());
        });
    }

    public function delete(B2BCustomerProfile $profile, ?User $actor): void
    {
        $profile->forceFill(['updated_by' => $actor?->id])->save();
        $profile->delete();
    }

    public function load(B2BCustomerProfile $profile): B2BCustomerProfile
    {
        return $profile->load(['customer', 'customerGroup', 'paymentTerm']);
    }

    private function profileData(array $data, ?User $actor, bool $creating = false): array
    {
        $active = $data['status'] === 'active';

        return [
            'customer_group_id' => $data['customer_group_id'],
            'payment_term_id' => $data['payment_term_id'] ?? null,
            'status' => $data['status'],
            'credit_limit' => $data['credit_limit'] ?? 0,
            'notes' => $data['notes'] ?? null,
            'approved_at' => $active ? now() : null,
            'approved_by' => $active ? $actor?->id : null,
            ...($creating ? ['created_by' => $actor?->id] : []),
            'updated_by' => $actor?->id,
        ];
    }
}
