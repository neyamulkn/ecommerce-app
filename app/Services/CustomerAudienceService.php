<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\CustomerAudience;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\Cursor;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CustomerAudienceService
{
    /** @var array<string, bool> */
    private array $customerMatchCache = [];

    /** @var array<string, bool> */
    private array $tableExistsCache = [];

    public function paginate(array $filters): LengthAwarePaginator
    {
        return CustomerAudience::query()
            ->select([
                'id', 'name', 'description', 'type', 'filters', 'estimated_count',
                'rules_version', 'is_active', 'created_at', 'updated_at',
            ])
            ->when(filled($filters['search'] ?? null), fn (Builder $query) => $query->where('name', 'like', trim((string) $filters['search']).'%'))
            ->when(isset($filters['status']) && $filters['status'] !== '', fn (Builder $query) => $query->where('is_active', $filters['status'] === 'active'))
            ->when(filled($filters['type'] ?? null), fn (Builder $query) => $query->where('type', $filters['type']))
            ->latest('updated_at')
            ->paginate(min(100, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function save(array $data, ?CustomerAudience $audience, int $userId): CustomerAudience
    {
        return DB::transaction(function () use ($data, $audience, $userId): CustomerAudience {
            $audience ??= new CustomerAudience;
            $type = $data['type'] ?? 'dynamic';
            $memberIds = collect($data['member_ids'] ?? [])->map(fn ($id): int => (int) $id)->unique()->values();

            $audience->fill(Arr::except($data, ['member_ids']));
            $audience->type = $type;
            $audience->filters = $type === 'dynamic' ? ($data['filters'] ?? []) : [];
            $audience->rules_version = $audience->exists ? ((int) $audience->rules_version + 1) : 1;
            $audience->created_by ??= $userId;
            $audience->updated_by = $userId;
            $audience->estimated_count = $type === 'static'
                ? $memberIds->count()
                : $this->customerQuery($audience->filters ?? [])->count();
            $audience->save();

            if ($type === 'static') {
                $audience->members()->sync($memberIds->all());
            } else {
                $audience->members()->detach();
            }

            return $audience->refresh()->loadMissing('members:id');
        });
    }

    public function options(string $search = ''): array
    {
        return CustomerAudience::query()
            ->where('is_active', true)
            ->when(filled($search), fn (Builder $query) => $query->where('name', 'like', trim($search).'%'))
            ->latest('updated_at')
            ->limit(50)
            ->get(['id', 'name', 'description', 'type', 'estimated_count', 'rules_version'])
            ->all();
    }

    public function customerCandidates(array $filters): CursorPaginator
    {
        $selectedIds = collect($filters['selected_ids'] ?? [])->map(fn ($id): int => (int) $id)->all();
        $search = trim((string) ($filters['search'] ?? ''));

        return Customer::query()
            ->select([
                'id', 'customer_code', 'name', 'email', 'phone', 'customer_type',
                'customer_group', 'status', 'lifetime_value',
            ])
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('name', 'like', $search.'%')
                ->orWhere('email', 'like', $search.'%')
                ->orWhere('phone', 'like', $search.'%')
                ->orWhere('customer_code', 'like', $search.'%')))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['customer_type'] ?? null), fn (Builder $query) => $query->where('customer_type', $filters['customer_type']))
            ->when(($filters['selected_only'] ?? false), fn (Builder $query) => $selectedIds
                ? $query->whereKey($selectedIds)
                : $query->whereRaw('1 = 0'))
            ->orderByDesc('id')
            ->cursorPaginate(
                perPage: min(50, max(1, (int) ($filters['per_page'] ?? 20))),
                cursor: filled($filters['cursor'] ?? null)
                    ? Cursor::fromEncoded($filters['cursor'])
                    : null,
            );
    }

    public function metadata(): array
    {
        $groups = [[
            'key' => 'customer',
            'label' => 'Customer profile',
            'description' => 'Basic customer, location and contact conditions.',
            'fields' => [
                $this->optionField('customer_type', 'Customer type', 'customers', 'customer_type'),
                $this->optionField('status', 'Customer status', 'customers', 'status'),
                $this->optionField('customer_group', 'Customer group', 'customers', 'customer_group'),
                $this->locationField('country', 'Country', ['country', 'present_country']),
                $this->locationField('state', 'State / division', ['state', 'present_state']),
                $this->locationField('city', 'City', ['city', 'present_city']),
                ['key' => 'tag', 'label' => 'Customer tag', 'type' => 'text', 'placeholder' => 'e.g. wholesale'],
                ['key' => 'has_email', 'label' => 'Has email address', 'type' => 'boolean'],
                ['key' => 'has_phone', 'label' => 'Has phone number', 'type' => 'boolean'],
                ['key' => 'has_whatsapp', 'label' => 'Has WhatsApp number', 'type' => 'boolean'],
            ],
        ], [
            'key' => 'activity',
            'label' => 'Activity & value',
            'description' => 'Account age, recent activity and lifetime value.',
            'fields' => [
                ['key' => 'created_from', 'label' => 'Customer joined from', 'type' => 'date'],
                ['key' => 'created_to', 'label' => 'Customer joined until', 'type' => 'date'],
                ['key' => 'inactive_days', 'label' => 'No activity for at least (days)', 'type' => 'number', 'min' => 1, 'placeholder' => 'e.g. 90'],
                ['key' => 'min_lifetime_value', 'label' => 'Minimum lifetime value', 'type' => 'number', 'min' => 0, 'placeholder' => 'e.g. 5000'],
            ],
        ]];

        if ($this->tableExists('ecommerce_orders')) {
            $groups[] = [
                'key' => 'orders',
                'label' => 'Orders',
                'description' => 'Reusable order history conditions.',
                'fields' => [
                    ['key' => 'last_order_from', 'label' => 'Last order from', 'type' => 'date'],
                    ['key' => 'last_order_to', 'label' => 'Last order until', 'type' => 'date'],
                    ['key' => 'min_order_count', 'label' => 'Minimum order count', 'type' => 'number', 'min' => 0],
                    ['key' => 'max_order_count', 'label' => 'Maximum order count', 'type' => 'number', 'min' => 0],
                ],
            ];
        }

        if ($this->tableExists('ecommerce_orders')) {
            $groups[] = [
                'key' => 'orders',
                'label' => 'Ecommerce orders',
                'description' => 'Order frequency, recency and completed spending.',
                'fields' => [
                    ['key' => 'last_order_from', 'label' => 'Last order from', 'type' => 'date'],
                    ['key' => 'last_order_to', 'label' => 'Last order until', 'type' => 'date'],
                    ['key' => 'no_order_days', 'label' => 'No order for at least (days)', 'type' => 'number', 'min' => 1, 'placeholder' => 'e.g. 60'],
                    ['key' => 'min_order_count', 'label' => 'Minimum order count', 'type' => 'number', 'min' => 0],
                    ['key' => 'max_order_count', 'label' => 'Maximum order count', 'type' => 'number', 'min' => 0],
                    ['key' => 'min_order_spend', 'label' => 'Minimum completed spending', 'type' => 'number', 'min' => 0],
                    ['key' => 'max_order_spend', 'label' => 'Maximum completed spending', 'type' => 'number', 'min' => 0],
                ],
            ];
        }

        return [
            'groups' => collect($groups)->map(fn (array $group) => [
                ...$group,
                'fields' => collect($group['fields'])->filter()->values()->all(),
            ])->values()->all(),
            'presets' => [
                ['name' => 'All active customers', 'filters' => ['status' => 'active']],
                ['name' => 'New customers', 'filters' => ['created_from' => now()->subDays(30)->toDateString(), 'status' => 'active']],
                ['name' => 'High-value customers', 'filters' => ['min_lifetime_value' => 10000, 'status' => 'active']],
                ...$this->tableExists('ecommerce_orders') ? [
                    ['name' => 'First-time buyers', 'filters' => ['min_order_count' => 1, 'max_order_count' => 1, 'status' => 'active']],
                    ['name' => 'Repeat buyers', 'filters' => ['min_order_count' => 2, 'status' => 'active']],
                    ['name' => 'Customers without orders', 'filters' => ['max_order_count' => 0, 'status' => 'active']],
                ] : [],
            ],
        ];
    }

    public function preview(
        array $filters,
        ?string $cursor = null,
        int $perPage = 15,
        bool $includeCount = true,
    ): array {
        $query = $this->customerQuery($filters);
        $perPage = min(50, max(1, $perPage));
        $paginator = (clone $query)
            ->orderBy('customers.id')
            ->cursorPaginate(
                perPage: $perPage,
                columns: [
                    'customers.id', 'customers.name', 'customers.email',
                    'customers.phone', 'customers.whatsapp_number',
                ],
                cursor: filled($cursor) ? Cursor::fromEncoded($cursor) : null,
            );

        return [
            'estimated_count' => $includeCount ? (clone $query)->count() : null,
            'recipients' => $paginator->items(),
            'pagination' => [
                'per_page' => $perPage,
                'next_cursor' => $paginator->nextCursor()?->encode(),
                'previous_cursor' => $paginator->previousCursor()?->encode(),
                'has_more' => $paginator->hasMorePages(),
            ],
        ];
    }

    public function customerQuery(array $filters): Builder
    {
        $query = Customer::query()
            ->when($filters['customer_type'] ?? null, fn (Builder $query, string $value) => $query->where('customer_type', $value))
            ->when($filters['status'] ?? null, fn (Builder $query, string $value) => $query->where('status', $value), fn (Builder $query) => $query->where('status', '!=', 'inactive'))
            ->when($filters['customer_group'] ?? null, fn (Builder $query, string $value) => $query->where('customer_group', $value))
            ->when($filters['country'] ?? null, fn (Builder $query, string $value) => $this->whereLocation($query, 'country', 'present_country', $value))
            ->when($filters['state'] ?? null, fn (Builder $query, string $value) => $this->whereLocation($query, 'state', 'present_state', $value))
            ->when($filters['city'] ?? null, fn (Builder $query, string $value) => $this->whereLocation($query, 'city', 'present_city', $value))
            ->when($filters['tag'] ?? null, fn (Builder $query, string $value) => $query->whereJsonContains('tags', $value))
            ->when($filters['has_email'] ?? false, fn (Builder $query) => $query->whereNotNull('email')->where('email', '!=', ''))
            ->when($filters['has_phone'] ?? false, fn (Builder $query) => $query->whereNotNull('phone')->where('phone', '!=', ''))
            ->when($filters['has_whatsapp'] ?? false, fn (Builder $query) => $query->where(fn (Builder $contact) => $contact->whereNotNull('whatsapp_number')->where('whatsapp_number', '!=', '')->orWhere(fn (Builder $phone) => $phone->whereNotNull('phone')->where('phone', '!=', ''))))
            ->when($filters['created_from'] ?? null, fn (Builder $query, string $value) => $query->where('customers.created_at', '>=', TimezoneDateTime::startOfDay($value)))
            ->when($filters['created_to'] ?? null, fn (Builder $query, string $value) => $query->where('customers.created_at', '<=', TimezoneDateTime::endOfDay($value)))
            ->when($filters['inactive_days'] ?? null, fn (Builder $query, int $days) => $query->where(fn (Builder $activity) => $activity->whereNull('last_activity_at')->orWhere('last_activity_at', '<=', now()->subDays($days))))
            ->when($filters['min_lifetime_value'] ?? null, fn (Builder $query, mixed $value) => $query->where('lifetime_value', '>=', $value))
            ->when($filters['last_order_from'] ?? null, fn (Builder $query, string $value) => $query->where('last_order_at', '>=', TimezoneDateTime::startOfDay($value)))
            ->when($filters['last_order_to'] ?? null, fn (Builder $query, string $value) => $query->where('last_order_at', '<=', TimezoneDateTime::endOfDay($value)))
            ->when($filters['include_customer_ids'] ?? null, fn (Builder $query, array $ids) => $query->whereIn('customers.id', $ids))
            ->when($filters['exclude_customer_ids'] ?? null, fn (Builder $query, array $ids) => $query->whereNotIn('customers.id', $ids))
            ->when($filters['include_recipient_ids'] ?? null, fn (Builder $query, array $ids) => $query->whereIn('customers.id', $ids))
            ->when($filters['exclude_recipient_ids'] ?? null, fn (Builder $query, array $ids) => $query->whereNotIn('customers.id', $ids));

        if ($this->tableExists('ecommerce_orders')) {
            $orderCount = '(select count(*) from ecommerce_orders where ecommerce_orders.customer_id = customers.id)';
            $query
                ->when(array_key_exists('min_order_count', $filters), fn (Builder $query) => $query->whereRaw($orderCount.' >= ?', [(int) $filters['min_order_count']]))
                ->when(array_key_exists('max_order_count', $filters), fn (Builder $query) => $query->whereRaw($orderCount.' <= ?', [(int) $filters['max_order_count']]));
        }

        if ($this->tableExists('ecommerce_orders')) {
            $orderBase = " from ecommerce_orders where ecommerce_orders.customer_id = customers.id and ecommerce_orders.order_status in ('completed', 'partially_returned')";
            $orderCount = '(select count(*)'.$orderBase.')';
            $orderSpend = '(select coalesce(sum(ecommerce_orders.grand_total), 0)'.$orderBase." and ecommerce_orders.payment_status in ('paid', 'partially_refunded'))";
            $lastOrder = '(select max(ecommerce_orders.placed_at)'.$orderBase.')';

            $query
                ->when(array_key_exists('min_order_count', $filters), fn (Builder $query) => $query->whereRaw($orderCount.' >= ?', [(int) $filters['min_order_count']]))
                ->when(array_key_exists('max_order_count', $filters), fn (Builder $query) => $query->whereRaw($orderCount.' <= ?', [(int) $filters['max_order_count']]))
                ->when(array_key_exists('min_order_spend', $filters), fn (Builder $query) => $query->whereRaw($orderSpend.' >= ?', [$filters['min_order_spend']]))
                ->when(array_key_exists('max_order_spend', $filters), fn (Builder $query) => $query->whereRaw($orderSpend.' <= ?', [$filters['max_order_spend']]))
                ->when($filters['last_order_from'] ?? null, fn (Builder $query, string $value) => $query->whereRaw($lastOrder.' >= ?', [$value.' 00:00:00']))
                ->when($filters['last_order_to'] ?? null, fn (Builder $query, string $value) => $query->whereRaw($lastOrder.' <= ?', [$value.' 23:59:59']))
                ->when($filters['no_order_days'] ?? null, fn (Builder $query, int $days) => $query->where(fn (Builder $recent) => $recent->whereRaw($lastOrder.' <= ?', [now()->subDays($days)])->orWhereRaw($lastOrder.' is null')));
        }

        return $query;
    }

    public function recipientQuery(array $filters): Builder
    {
        return $this->customerQuery($filters);
    }

    public function customerMatchesAny(array $audienceIds, Customer $customer): bool
    {
        $ids = collect($audienceIds)->map(fn ($id): int => (int) $id)->filter()->unique()->sort()->values();
        if ($ids->isEmpty()) {
            return false;
        }

        $cacheKey = $customer->getKey().':'.$ids->implode(',');

        if (array_key_exists($cacheKey, $this->customerMatchCache)) {
            return $this->customerMatchCache[$cacheKey];
        }

        $audiences = CustomerAudience::query()
            ->where('is_active', true)
            ->whereKey($ids)
            ->get(['id', 'type', 'filters']);
        if ($audiences->isEmpty()) {
            return $this->customerMatchCache[$cacheKey] = false;
        }

        $staticIds = $audiences->where('type', 'static')->modelKeys();
        if ($staticIds && DB::table('customer_audience_members')
            ->whereIn('audience_id', $staticIds)
            ->where('customer_id', $customer->getKey())
            ->exists()) {
            return $this->customerMatchCache[$cacheKey] = true;
        }

        $dynamicAudiences = $audiences
            ->where('type', 'dynamic')
            ->unique(fn (CustomerAudience $audience): string => hash(
                'sha256',
                json_encode($audience->filters ?? [], JSON_THROW_ON_ERROR),
            ));
        if ($dynamicAudiences->isEmpty()) {
            return $this->customerMatchCache[$cacheKey] = false;
        }

        $queries = $dynamicAudiences->map(fn (CustomerAudience $audience): Builder => $this
            ->customerQuery($audience->filters ?? [])
            ->whereKey($customer->getKey())
            ->select('customers.id'));
        $matchQuery = $queries->shift();
        $queries->each(fn (Builder $query) => $matchQuery->unionAll($query));

        return $this->customerMatchCache[$cacheKey] = DB::query()
            ->fromSub($matchQuery, 'audience_matches')
            ->limit(1)
            ->exists();
    }

    private function whereLocation(Builder $query, string $legacy, string $current, string $value): Builder
    {
        return $query->where(fn (Builder $location) => $location->where($legacy, $value)->orWhere($current, $value));
    }

    private function optionField(string $key, string $label, string $table, string $column): array
    {
        return [
            'key' => $key,
            'label' => $label,
            'type' => 'select',
            'options' => DB::table($table)->whereNotNull($column)->where($column, '!=', '')->distinct()->orderBy($column)->limit(100)->pluck($column)->values()->all(),
        ];
    }

    private function locationField(string $key, string $label, array $columns): array
    {
        return [
            'key' => $key,
            'label' => $label,
            'type' => 'select',
            'options' => collect($columns)->flatMap(fn (string $column) => DB::table('customers')->whereNotNull($column)->where($column, '!=', '')->distinct()->limit(100)->pluck($column))->unique()->sort()->values()->all(),
        ];
    }

    private function tableExists(string $table): bool
    {
        return $this->tableExistsCache[$table] ??= Schema::hasTable($table);
    }
}
