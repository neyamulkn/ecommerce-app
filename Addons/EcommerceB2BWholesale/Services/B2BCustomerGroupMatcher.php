<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use App\Models\Customer;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class B2BCustomerGroupMatcher
{
    public function meta(): array
    {
        return [
            'filters' => [
                ['key' => 'customer_type', 'label' => 'Customer type', 'type' => 'select', 'group' => 'Customer', 'options' => ['individual', 'company']],
                $this->tagFilter(),
                $this->locationFilter('country', 'Country', ['country', 'present_country']),
                $this->locationFilter('state', 'State / division', ['state', 'present_state']),
                $this->locationFilter('city', 'City', ['city', 'present_city']),
            ],
        ];
    }

    public function preview(array $filters, int $page = 1, int $perPage = 10): array
    {
        $previewFilters = $filters;
        $excludedIds = array_map('intval', (array) ($previewFilters['exclude_customer_ids'] ?? []));
        unset($previewFilters['exclude_customer_ids']);
        $matchingQuery = $this->customerQuery($previewFilters);
        $page = max(1, $page);
        $perPage = min(max(1, $perPage), 50);
        $matchedCount = (clone $matchingQuery)->count();
        $excludedMatches = $excludedIds === [] ? 0 : (clone $matchingQuery)->whereIn('customers.id', $excludedIds)->count();
        $count = max(0, $matchedCount - $excludedMatches);

        return [
            'matched_count' => $matchedCount,
            'estimated_count' => $count,
            'customers' => (clone $matchingQuery)->orderBy('id')->forPage($page, $perPage)->get([
                'id', 'customer_code', 'name', 'company_name', 'email', 'phone',
                'customer_type', 'status', 'country', 'present_country', 'present_city',
            ]),
            'pagination' => [
                'current_page' => $page,
                'per_page' => $perPage,
                'total' => $matchedCount,
                'last_page' => max(1, (int) ceil($matchedCount / $perPage)),
                'has_more' => $page * $perPage < $matchedCount,
            ],
        ];
    }

    public function customerQuery(array $filters): Builder
    {
        $query = Customer::query()
            ->where('status', 'active')
            ->when($filters['customer_type'] ?? null, fn (Builder $q, string $value) => $q->where('customer_type', $value))
            ->when($filters['country'] ?? null, fn (Builder $q, string $value) => $q->where(fn (Builder $inner) => $inner->where('country', $value)->orWhere('present_country', $value)))
            ->when($filters['state'] ?? null, fn (Builder $q, string $value) => $q->where(fn (Builder $inner) => $inner->where('state', $value)->orWhere('present_state', $value)))
            ->when($filters['city'] ?? null, fn (Builder $q, string $value) => $q->where(fn (Builder $inner) => $inner->where('city', $value)->orWhere('present_city', $value)))
            ->when($filters['tag'] ?? null, fn (Builder $q, string $value) => $q->whereJsonContains('tags', $value))
            ->when($filters['exclude_customer_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereNotIn('customers.id', $ids));

        return $query;
    }

    public function syncAll(?int $actorId = null): void
    {
        Customer::query()->select('id')->chunkById(200, function ($customers) use ($actorId): void {
            $customers->each(fn (Customer $customer) => $this->syncCustomer($customer, $actorId));
        });
    }

    public function syncCustomer(Customer $customer, ?int $actorId = null): void
    {
        $profile = B2BCustomerProfile::withTrashed()->where('customer_id', $customer->id)->first();
        $assignmentSource = data_get($profile?->metadata, 'group_assignment_source');

        if ($assignmentSource === 'manual') {
            return;
        }

        $group = B2BCustomerGroup::query()
            ->where('assignment_method', 'automatic')
            ->where('status', 'active')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->first(fn (B2BCustomerGroup $candidate) => $this->customerQuery($candidate->filters ?? [])->whereKey($customer->id)->exists());

        if (! $group) {
            if ($profile && $assignmentSource === 'automatic') {
                $metadata = (array) $profile->metadata;
                unset($metadata['group_assignment_source']);
                $profile->forceFill(['customer_group_id' => null, 'metadata' => $metadata, 'updated_by' => $actorId])->save();
            }

            return;
        }

        $profile ??= new B2BCustomerProfile(['customer_id' => $customer->id]);
        $metadata = (array) $profile->metadata;
        $metadata['group_assignment_source'] = 'automatic';
        $profile->forceFill([
            'customer_group_id' => $group->id,
            'status' => 'active',
            'credit_limit' => $profile->credit_limit ?: 0,
            'approved_at' => now(),
            'approved_by' => $actorId ?: $profile->approved_by,
            'created_by' => $profile->created_by ?: $actorId,
            'updated_by' => $actorId,
            'metadata' => $metadata,
            'deleted_at' => null,
        ])->save();
    }

    private function locationFilter(string $key, string $label, array $columns): array
    {
        $options = collect($columns)->flatMap(fn (string $column) => DB::table('customers')->whereNull('deleted_at')
            ->whereNotNull($column)->where($column, '!=', '')->distinct()->pluck($column))
            ->map(fn ($value) => trim((string) $value))->filter()->unique(fn ($value) => mb_strtolower($value))
            ->sort(SORT_NATURAL | SORT_FLAG_CASE)->take(200)->values()->all();

        return ['key' => $key, 'label' => $label, 'type' => $options === [] ? 'hidden' : 'select', 'group' => 'Location', 'options' => $options];
    }

    private function tagFilter(): array
    {
        $options = Customer::query()->whereNotNull('tags')->get(['tags'])->flatMap(fn (Customer $customer) => (array) $customer->tags)
            ->map(fn ($value) => trim((string) $value))->filter()->unique(fn ($value) => mb_strtolower($value))
            ->sort(SORT_NATURAL | SORT_FLAG_CASE)->take(200)->values()->all();

        return ['key' => 'tag', 'label' => 'Customer tags', 'type' => $options === [] ? 'hidden' : 'select', 'group' => 'Customer', 'options' => $options];
    }
}
