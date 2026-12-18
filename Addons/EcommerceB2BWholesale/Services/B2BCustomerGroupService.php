<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use App\Models\Customer;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class B2BCustomerGroupService
{
    public function __construct(private readonly B2BCustomerGroupMatcher $matcher) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 5), 100);

        return B2BCustomerGroup::query()
            ->withCount('customerProfiles')
            ->when($search !== '', fn (Builder $query) => $query->where(function (Builder $fields) use ($search): void {
                $fields->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            }))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function customerOptions(array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $country = trim((string) ($filters['country'] ?? ''));
        $membership = $filters['membership'] ?? 'all';
        $groupId = filled($filters['group_id'] ?? null) ? (int) $filters['group_id'] : null;
        $perPage = min(max((int) ($filters['per_page'] ?? 10), 5), 50);

        return Customer::query()
            ->select('customers.*')
            ->leftJoin('b2b_customer_profiles as b2b_profile', function ($join): void {
                $join->on('b2b_profile.customer_id', '=', 'customers.id')->whereNull('b2b_profile.deleted_at');
            })
            ->leftJoin('b2b_customer_groups as b2b_group', 'b2b_group.id', '=', 'b2b_profile.customer_group_id')
            ->addSelect([
                'b2b_profile.id as b2b_profile_id',
                'b2b_profile.customer_group_id as current_group_id',
                'b2b_profile.status as b2b_status',
                'b2b_group.name as current_group_name',
            ])
            ->when($search !== '', fn (Builder $query) => $query->where(function (Builder $fields) use ($search): void {
                $fields->where('customers.name', 'like', "%{$search}%")
                    ->orWhere('customers.company_name', 'like', "%{$search}%")
                    ->orWhere('customers.email', 'like', "%{$search}%")
                    ->orWhere('customers.phone', 'like', "%{$search}%")
                    ->orWhere('customers.customer_code', 'like', "%{$search}%");
            }))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('customers.status', $filters['status']))
            ->when(filled($filters['customer_type'] ?? null), fn (Builder $query) => $query->where('customers.customer_type', $filters['customer_type']))
            ->when($country !== '', fn (Builder $query) => $query->where(function (Builder $fields) use ($country): void {
                $fields->where('customers.present_country', 'like', "%{$country}%")
                    ->orWhere('customers.country', 'like', "%{$country}%");
            }))
            ->when($membership === 'selected' && $groupId, fn (Builder $query) => $query->where('b2b_profile.customer_group_id', $groupId))
            ->when($membership === 'ungrouped', fn (Builder $query) => $query->whereNull('b2b_profile.customer_group_id'))
            ->when($membership === 'other' && $groupId, fn (Builder $query) => $query->whereNotNull('b2b_profile.customer_group_id')->where('b2b_profile.customer_group_id', '!=', $groupId))
            ->orderBy('customers.name')
            ->paginate($perPage)
            ->through(fn (Customer $customer) => [
                'id' => $customer->id,
                'customer_code' => $customer->customer_code,
                'name' => $customer->name,
                'company_name' => $customer->company_name,
                'email' => $customer->email,
                'phone' => $customer->phone,
                'customer_type' => $customer->customer_type,
                'status' => $customer->status,
                'country' => $customer->present_country ?: $customer->country,
                'b2b_profile_id' => $customer->b2b_profile_id,
                'current_group_id' => $customer->current_group_id ? (int) $customer->current_group_id : null,
                'current_group_name' => $customer->current_group_name,
                'b2b_status' => $customer->b2b_status,
            ]);
    }

    public function create(array $data, ?User $actor): B2BCustomerGroup
    {
        return DB::transaction(function () use ($data, $actor): B2BCustomerGroup {
            $group = B2BCustomerGroup::query()->create($this->groupData($data));
            $this->syncAssignments($group, $data, $actor);

            return $this->load($group);
        });
    }

    public function update(B2BCustomerGroup $group, array $data, ?User $actor): B2BCustomerGroup
    {
        return DB::transaction(function () use ($group, $data, $actor): B2BCustomerGroup {
            $group->update($this->groupData($data, $group));
            $this->syncAssignments($group, $data, $actor);

            return $this->load($group->refresh());
        });
    }

    public function delete(B2BCustomerGroup $group, ?User $actor): void
    {
        DB::transaction(function () use ($group, $actor): void {
            $group->customerProfiles()->each(function (B2BCustomerProfile $profile) use ($actor): void {
                $metadata = (array) $profile->metadata;
                unset($metadata['group_assignment_source']);
                $profile->forceFill([
                    'customer_group_id' => null,
                    'metadata' => $metadata,
                    'updated_by' => $actor?->id,
                ])->save();
            });
            $group->delete();
            $this->matcher->syncAll($actor?->id);
        });
    }

    public function load(B2BCustomerGroup $group): B2BCustomerGroup
    {
        return $group->load('customerProfiles:id,customer_id,customer_group_id')->loadCount('customerProfiles');
    }

    private function groupData(array $data, ?B2BCustomerGroup $group = null): array
    {
        return [
            'name' => $data['name'],
            'slug' => $this->uniqueSlug($data['name'], $group),
            'description' => $data['description'] ?? null,
            'assignment_method' => $data['assignment_method'],
            'filters' => $data['assignment_method'] === 'automatic' ? ($data['filters'] ?? []) : null,
            'estimated_count' => $data['assignment_method'] === 'automatic'
                ? $this->matcher->customerQuery($data['filters'] ?? [])->count()
                : count($data['customer_ids'] ?? []),
            'status' => $data['status'],
            'sort_order' => $data['sort_order']
                ?? $group?->sort_order
                ?? ((int) B2BCustomerGroup::query()->max('sort_order') + 10),
        ];
    }

    private function uniqueSlug(string $name, ?B2BCustomerGroup $group = null): string
    {
        $base = Str::slug($name) ?: 'customer-group';
        $slug = $base;
        $suffix = 2;

        while (B2BCustomerGroup::withTrashed()->where('slug', $slug)->when($group, fn (Builder $query) => $query->whereKeyNot($group->id))->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }

    private function syncCustomers(B2BCustomerGroup $group, array $customerIds, ?User $actor): void
    {
        $selectedIds = collect($customerIds)->map(fn ($id) => (int) $id)->unique()->values();

        B2BCustomerProfile::query()
            ->where('customer_group_id', $group->id)
            ->when($selectedIds->isNotEmpty(), fn (Builder $query) => $query->whereNotIn('customer_id', $selectedIds))
            ->get()
            ->each(function (B2BCustomerProfile $profile) use ($actor): void {
                $metadata = (array) $profile->metadata;
                unset($metadata['group_assignment_source']);
                $profile->forceFill([
                    'customer_group_id' => null,
                    'metadata' => $metadata,
                    'updated_by' => $actor?->id,
                ])->save();
            });

        foreach ($selectedIds as $customerId) {
            $profile = B2BCustomerProfile::withTrashed()->firstOrNew(['customer_id' => $customerId]);
            $creating = ! $profile->exists;
            $profile->customer_group_id = $group->id;
            $profile->status ??= 'active';
            $profile->credit_limit ??= 0;
            $profile->approved_at ??= now();
            $profile->approved_by ??= $actor?->id;
            $profile->created_by ??= $actor?->id;
            $profile->updated_by = $actor?->id;
            $metadata = (array) $profile->metadata;
            $metadata['group_assignment_source'] = 'manual';
            $profile->metadata = $metadata;
            $profile->deleted_at = null;
            $profile->save();

            if ($creating) {
                $profile->refresh();
            }
        }
    }

    private function syncAssignments(B2BCustomerGroup $group, array $data, ?User $actor): void
    {
        if ($data['assignment_method'] === 'manual') {
            $this->syncCustomers($group, $data['customer_ids'] ?? [], $actor);

            return;
        }

        $group->customerProfiles()->get()->each(function (B2BCustomerProfile $profile) use ($actor): void {
            $metadata = (array) $profile->metadata;

            if (($metadata['group_assignment_source'] ?? null) !== 'manual') {
                return;
            }

            unset($metadata['group_assignment_source']);
            $profile->forceFill([
                'customer_group_id' => null,
                'metadata' => $metadata,
                'updated_by' => $actor?->id,
            ])->save();
        });
        $this->matcher->syncAll($actor?->id);
    }
}
