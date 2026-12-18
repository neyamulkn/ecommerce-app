<?php

namespace Modules\Marketing\Services;

use App\Models\Customer;
use App\Models\NewsletterSubscriber;
use App\Support\ModuleStatus;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\CRM\Models\CrmLead;
use Modules\Marketing\Models\MarketingAudience;

class MarketingAudienceService
{
    public function sources(): array
    {
        $sources = [[
            'key' => 'customers',
            'label' => 'Customers',
            'description' => 'Filter customers using profile, contact, location, and order details.',
            'filters' => [
                ['key' => 'customer_type', 'label' => 'Customer type', 'type' => 'select', 'group' => 'Customer', 'options' => $this->customerOptions('customer_type')],
                ['key' => 'status', 'label' => 'Customer status', 'type' => 'select', 'group' => 'Customer', 'options' => $this->customerOptions('status')],
                $this->customerTagFilter(),
                $this->locationFilter('country', 'Country', ['country', 'present_country']),
                $this->locationFilter('state', 'State / division', ['state', 'present_state']),
                $this->locationFilter('city', 'City', ['city', 'present_city']),
                ['key' => 'has_email', 'label' => 'Has email address', 'type' => 'boolean', 'group' => 'Contact availability'],
                ['key' => 'has_phone', 'label' => 'Has SMS phone number', 'type' => 'boolean', 'group' => 'Contact availability'],
                ['key' => 'has_whatsapp', 'label' => 'Has WhatsApp-ready number', 'type' => 'boolean', 'group' => 'Contact availability'],
                ['key' => 'last_order_from', 'label' => 'Last order from', 'type' => 'date', 'group' => 'Orders & value'],
                ['key' => 'last_order_to', 'label' => 'Last order until', 'type' => 'date', 'group' => 'Orders & value'],
                ['key' => 'inactive_days', 'label' => 'No order for at least (days)', 'type' => 'number', 'group' => 'Orders & value', 'min' => 1, 'placeholder' => 'e.g. 90'],
                ['key' => 'min_order_count', 'label' => 'Minimum order count', 'type' => 'number', 'group' => 'Orders & value', 'min' => 0, 'placeholder' => 'e.g. 2'],
                ['key' => 'max_order_count', 'label' => 'Maximum order count', 'type' => 'number', 'group' => 'Orders & value', 'min' => 0, 'placeholder' => 'e.g. 10'],
                ['key' => 'min_lifetime_value', 'label' => 'Minimum total spending', 'type' => 'number', 'group' => 'Orders & value', 'min' => 0, 'placeholder' => 'e.g. 50000'],
            ],
            'presets' => [
                ['name' => 'All active customers', 'description' => 'Reach everyone who is currently active.', 'filters' => []],
                ['name' => 'No orders yet', 'description' => 'Convert registered customers who have not ordered.', 'filters' => ['max_order_count' => 0]],
                ['name' => 'First-time customers', 'description' => 'Encourage customers with one order to return.', 'filters' => ['min_order_count' => 1, 'max_order_count' => 1]],
                ['name' => 'Repeat customers', 'description' => 'Reward customers who have ordered more than once.', 'filters' => ['min_order_count' => 2]],
                ['name' => 'Inactive for 90 days', 'description' => 'Win back previous customers who have gone quiet.', 'filters' => ['inactive_days' => 90]],
            ],
        ]];

        if ($this->crmAvailable()) {
            $sources[] = [
                'key' => 'crm',
                'label' => 'CRM',
                'description' => 'Target leads directly from CRM using their own contact details.',
                'filters' => [
                    ['key' => 'crm_status', 'label' => 'Lead status', 'type' => 'select', 'group' => 'CRM lead', 'options' => $this->crmOptions('status')],
                    ['key' => 'crm_source', 'label' => 'Lead source', 'type' => 'select', 'group' => 'CRM lead', 'options' => $this->crmOptions('source')],
                    ['key' => 'crm_priority', 'label' => 'Lead priority', 'type' => 'select', 'group' => 'CRM lead', 'options' => $this->crmOptions('priority')],
                    ['key' => 'crm_min_lead_score', 'label' => 'Minimum lead score', 'type' => 'number', 'group' => 'CRM lead', 'min' => 0, 'max' => 100, 'placeholder' => 'e.g. 70'],
                    $this->crmTagFilter(),
                    $this->crmLocationFilter('country', 'Country'),
                    $this->crmLocationFilter('state', 'State / division'),
                    $this->crmLocationFilter('city', 'City'),
                    ['key' => 'has_email', 'label' => 'Has email address', 'type' => 'boolean', 'group' => 'Contact availability'],
                    ['key' => 'has_phone', 'label' => 'Has phone number', 'type' => 'boolean', 'group' => 'Contact availability'],
                    ['key' => 'has_whatsapp', 'label' => 'Has WhatsApp-ready number', 'type' => 'boolean', 'group' => 'Contact availability'],
                ],
                'presets' => [
                    ['name' => 'All CRM leads', 'description' => 'Reach leads that have not become customers yet.', 'filters' => []],
                    ['name' => 'Hot CRM leads', 'description' => 'Follow up with leads marked as high priority.', 'filters' => ['crm_priority' => 'high']],
                    ['name' => 'Qualified CRM leads', 'description' => 'Target leads that are ready for the next step.', 'filters' => ['crm_status' => 'qualified']],
                ],
            ];
        }

        $sources[] = [
            'key' => 'newsletter', 'label' => 'Newsletter subscribers',
            'description' => 'People who subscribed through your website. Unsubscribed addresses are excluded automatically.',
            'filters' => [
                ['key' => 'subscribed_from', 'label' => 'Subscribed from', 'type' => 'date', 'group' => 'Signup date'],
                ['key' => 'subscribed_to', 'label' => 'Subscribed until', 'type' => 'date', 'group' => 'Signup date'],
            ],
            'presets' => [['name' => 'All subscribers', 'description' => 'Everyone who is still subscribed.', 'filters' => []]],
        ];

        return $sources;
    }

    public function paginate(array $filters): LengthAwarePaginator
    {
        return MarketingAudience::query()
            ->withCount('campaigns')
            ->when($filters['search'] ?? null, fn (Builder $query, string $search) => $query->where('name', 'like', "%{$search}%"))
            ->latest()->paginate(min((int) ($filters['per_page'] ?? 20), 100));
    }

    public function save(array $data, ?MarketingAudience $audience, int $userId): MarketingAudience
    {
        $this->ensureSourceAvailable($data['filters'] ?? []);
        $audience ??= new MarketingAudience;
        $audience->fill($data);
        $audience->created_by ??= $userId;
        $audience->estimated_count = $this->recipientQuery($data['filters'] ?? [])->count();
        $audience->save();

        return $audience->refresh();
    }

    public function preview(array $filters, int $page = 1, int $perPage = 15): array
    {
        $this->ensureSourceAvailable($filters);
        $query = $this->recipientQuery($filters);
        $source = $filters['source'] ?? 'customers';
        $page = max(1, $page);
        $perPage = min(max(1, $perPage), 50);
        $estimatedCount = (clone $query)->count();
        $recipients = (clone $query)
            ->orderBy('id')
            ->forPage($page, $perPage)
            ->get($source === 'newsletter' ? ['id', 'name', 'email', 'subscribed_at'] : ($source === 'crm'
                ? ['id', 'name', 'email', 'phone', 'whatsapp_number']
                : ['id', 'name', 'email', 'phone', 'whatsapp_number', 'last_order_at']));

        return [
            'source' => $source,
            'estimated_count' => $estimatedCount,
            'with_email' => (clone $query)->whereNotNull('email')->where('email', '!=', '')->count(),
            'with_phone' => $source === 'newsletter' ? 0 : (clone $query)->whereNotNull('phone')->where('phone', '!=', '')->count(),
            'with_whatsapp' => $source === 'newsletter' ? 0 : (clone $query)->where(function (Builder $q): void {
                $q->whereNotNull('whatsapp_number')->where('whatsapp_number', '!=', '')
                    ->orWhere(function (Builder $phone): void {
                        $phone->whereNotNull('phone')->where('phone', '!=', '');
                    });
            })->count(),
            'recipients' => $recipients,
            'pagination' => [
                'current_page' => $page,
                'per_page' => $perPage,
                'has_more' => $page * $perPage < $estimatedCount,
            ],
        ];
    }

    public function recipientQuery(array $filters): Builder
    {
        $this->ensureSourceAvailable($filters);

        if (($filters['source'] ?? '') === 'newsletter') {
            return NewsletterSubscriber::query()->whereNull('unsubscribed_at')
                ->when($filters['subscribed_from'] ?? null, fn (Builder $q, string $date) => $q->where('subscribed_at', '>=', TimezoneDateTime::startOfDay($date)))
                ->when($filters['subscribed_to'] ?? null, fn (Builder $q, string $date) => $q->where('subscribed_at', '<=', TimezoneDateTime::endOfDay($date)))
                ->when($filters['include_recipient_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereIn('id', $ids))
                ->when($filters['exclude_recipient_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereNotIn('id', $ids));
        }

        return ($filters['source'] ?? 'customers') === 'crm'
            ? $this->crmLeadQuery($filters)
            : $this->customerQuery($filters);
    }

    public function customerQuery(array $filters): Builder
    {
        $query = Customer::query()
            ->when($filters['customer_type'] ?? null, fn (Builder $q, string $value) => $q->where('customer_type', $value))
            ->when(
                $filters['status'] ?? null,
                fn (Builder $q, string $value) => $q->where('status', $value),
                fn (Builder $q) => $q->where('status', '!=', 'inactive'),
            )
            ->when($filters['country'] ?? null, fn (Builder $q, string $value) => $q->where(fn (Builder $inner) => $inner->where('country', $value)->orWhere('present_country', $value)))
            ->when($filters['state'] ?? null, fn (Builder $q, string $value) => $q->where(fn (Builder $inner) => $inner->where('state', $value)->orWhere('present_state', $value)))
            ->when($filters['city'] ?? null, fn (Builder $q, string $value) => $q->where(fn (Builder $inner) => $inner->where('city', $value)->orWhere('present_city', $value)))
            ->when($filters['tag'] ?? null, fn (Builder $q, string $value) => $q->whereJsonContains('tags', $value))
            ->when($filters['inactive_days'] ?? null, fn (Builder $q, int $days) => $q->whereNotNull('last_order_at')->where('last_order_at', '<=', now()->subDays($days)))
            ->when($filters['last_order_from'] ?? null, fn (Builder $q, string $value) => $q->where('last_order_at', '>=', TimezoneDateTime::startOfDay($value)))
            ->when($filters['last_order_to'] ?? null, fn (Builder $q, string $value) => $q->where('last_order_at', '<=', TimezoneDateTime::endOfDay($value)))
            ->when($filters['min_lifetime_value'] ?? null, fn (Builder $q, mixed $value) => $q->where('lifetime_value', '>=', $value))
            ->when($filters['has_email'] ?? false, fn (Builder $q) => $q->whereNotNull('email')->where('email', '!=', ''))
            ->when($filters['has_phone'] ?? false, fn (Builder $q) => $q->whereNotNull('phone')->where('phone', '!=', ''))
            ->when($filters['has_whatsapp'] ?? false, fn (Builder $q) => $q->where(function (Builder $contact): void {
                $contact->whereNotNull('whatsapp_number')->where('whatsapp_number', '!=', '')
                    ->orWhere(function (Builder $phone): void {
                        $phone->whereNotNull('phone')->where('phone', '!=', '');
                    });
            }))
            ->when($filters['include_recipient_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereIn('customers.id', $ids))
            ->when($filters['exclude_recipient_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereNotIn('customers.id', $ids));

        $orderCountSql = '(select count(*) from ecommerce_orders where ecommerce_orders.customer_id = customers.id)';
        $query
            ->when($filters['min_order_count'] ?? null, fn (Builder $q, mixed $value) => $q->whereRaw($orderCountSql.' >= ?', [(int) $value]))
            ->when(array_key_exists('max_order_count', $filters), fn (Builder $q) => $q->whereRaw($orderCountSql.' <= ?', [(int) $filters['max_order_count']]));

        return $query;
    }

    private function crmLeadQuery(array $filters): Builder
    {
        return CrmLead::query()
            ->whereNull('customer_id')
            ->when($filters['crm_status'] ?? null, fn (Builder $q, string $value) => $q->where('status', $value))
            ->when($filters['crm_source'] ?? null, fn (Builder $q, string $value) => $q->where('source', $value))
            ->when($filters['crm_priority'] ?? null, fn (Builder $q, string $value) => $q->where('priority', $value))
            ->when($filters['crm_min_lead_score'] ?? null, fn (Builder $q, mixed $value) => $q->where('lead_score', '>=', $value))
            ->when($filters['country'] ?? null, fn (Builder $q, string $value) => $q->where('country', $value))
            ->when($filters['state'] ?? null, fn (Builder $q, string $value) => $q->where('state', $value))
            ->when($filters['city'] ?? null, fn (Builder $q, string $value) => $q->where('city', $value))
            ->when($filters['tag'] ?? null, fn (Builder $q, string $value) => $q->whereJsonContains('tags', $value))
            ->when($filters['has_email'] ?? false, fn (Builder $q) => $q->whereNotNull('email')->where('email', '!=', ''))
            ->when($filters['has_phone'] ?? false, fn (Builder $q) => $q->whereNotNull('phone')->where('phone', '!=', ''))
            ->when($filters['has_whatsapp'] ?? false, fn (Builder $q) => $q->where(function (Builder $contact): void {
                $contact->whereNotNull('whatsapp_number')->where('whatsapp_number', '!=', '')
                    ->orWhere(function (Builder $phone): void {
                        $phone->whereNotNull('phone')->where('phone', '!=', '');
                    });
            }))
            ->when($filters['include_recipient_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereIn('crm_leads.id', $ids))
            ->when($filters['exclude_recipient_ids'] ?? null, fn (Builder $q, array $ids) => $q->whereNotIn('crm_leads.id', $ids));
    }

    private function crmAvailable(): bool
    {
        return Schema::hasTable('crm_leads')
            && ModuleStatus::enabled('crm');
    }

    private function ensureSourceAvailable(array $filters): void
    {
        $source = (string) ($filters['source'] ?? 'customers');
        $available = $source === 'customers' || $source === 'newsletter' || ($source === 'crm' && $this->crmAvailable());

        abort_unless($available, 422, 'The selected audience source is not available.');
    }

    private function customerOptions(string $column): array
    {
        return DB::table('customers')->whereNotNull($column)->where($column, '!=', '')
            ->distinct()->orderBy($column)->limit(100)->pluck($column)->values()->all();
    }

    private function customerLocationOptions(array $columns): array
    {
        return collect($columns)
            ->flatMap(fn (string $column) => DB::table('customers')
                ->whereNotNull($column)
                ->where($column, '!=', '')
                ->distinct()
                ->pluck($column))
            ->map(fn (mixed $value): string => trim((string) $value))
            ->filter()
            ->unique(fn (string $value): string => mb_strtolower($value))
            ->sort(SORT_NATURAL | SORT_FLAG_CASE)
            ->take(200)
            ->values()
            ->all();
    }

    private function customerTagFilter(): array
    {
        $options = Customer::query()
            ->whereNotNull('tags')
            ->get(['tags'])
            ->flatMap(fn (Customer $customer): array => (array) $customer->tags)
            ->map(fn (mixed $value): string => trim((string) $value))
            ->filter()
            ->unique(fn (string $value): string => mb_strtolower($value))
            ->sort(SORT_NATURAL | SORT_FLAG_CASE)
            ->take(200)
            ->values()
            ->all();

        return [
            'key' => 'tag',
            'label' => 'Customer tags',
            'type' => $options === [] ? 'hidden' : 'searchable-select',
            'group' => 'Customer',
            'options' => $options,
        ];
    }

    private function locationFilter(string $key, string $label, array $columns): array
    {
        $options = $this->customerLocationOptions($columns);

        return [
            'key' => $key,
            'label' => $label,
            'type' => count($options) > 1 ? 'searchable-select' : 'hidden',
            'group' => 'Location',
            'options' => $options,
            'default_value' => count($options) === 1 ? $options[0] : null,
        ];
    }

    private function crmOptions(string $column): array
    {
        return DB::table('crm_leads')->whereNull('deleted_at')->whereNull('customer_id')->whereNotNull($column)->where($column, '!=', '')
            ->distinct()->orderBy($column)->limit(100)->pluck($column)->values()->all();
    }

    private function crmTagFilter(): array
    {
        $options = CrmLead::query()
            ->whereNull('customer_id')
            ->whereNotNull('tags')
            ->get(['tags'])
            ->flatMap(fn (CrmLead $lead): array => (array) $lead->tags)
            ->map(fn (mixed $value): string => trim((string) $value))
            ->filter()
            ->unique(fn (string $value): string => mb_strtolower($value))
            ->sort(SORT_NATURAL | SORT_FLAG_CASE)
            ->take(200)
            ->values()
            ->all();

        return [
            'key' => 'tag',
            'label' => 'Lead tags',
            'type' => $options === [] ? 'hidden' : 'searchable-select',
            'group' => 'CRM lead',
            'options' => $options,
        ];
    }

    private function crmLocationFilter(string $key, string $label): array
    {
        $options = DB::table('crm_leads')
            ->whereNull('deleted_at')
            ->whereNull('customer_id')
            ->whereNotNull($key)
            ->where($key, '!=', '')
            ->distinct()
            ->orderBy($key)
            ->limit(200)
            ->pluck($key)
            ->values()
            ->all();

        return [
            'key' => $key,
            'label' => $label,
            'type' => count($options) > 1 ? 'searchable-select' : 'hidden',
            'group' => 'Location',
            'options' => $options,
            'default_value' => count($options) === 1 ? $options[0] : null,
        ];
    }
}
