<?php

namespace Modules\CRM\Services;

use App\Contracts\DashboardSummaryProvider;
use App\Models\InstalledPackage;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use App\Support\TimezoneDateTime;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmPipelineStage;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\SupportTickets\Models\SupportTicket;

class CrmDashboardService implements DashboardSummaryProvider
{
    private ?User $viewer = null;

    public function __construct(
        private readonly CrmRecordAccessService $access,
        private readonly CrmFollowUpStatusService $followUpStatuses,
        private readonly CrmSettingsService $settings,
    ) {}

    public function dashboardSummary(User $user): array
    {
        $this->viewer = $user;
        $row = $this->leadQuery()
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN converted_at IS NULL AND status NOT IN ('converted', 'won', 'lost') THEN 1 ELSE 0 END) as active")
            ->selectRaw('SUM(CASE WHEN converted_at IS NULL AND status = ? THEN 1 ELSE 0 END) as new_leads', [$this->defaultLeadStatus()])
            ->selectRaw("SUM(CASE WHEN status IN ('converted', 'won') OR converted_at IS NOT NULL THEN 1 ELSE 0 END) as converted")
            ->first();

        return [
            'primary' => ['label' => 'Active leads', 'value' => (int) $row->active],
            'metrics' => [
                ['label' => 'New', 'value' => (int) $row->new_leads],
                ['label' => 'Converted', 'value' => (int) $row->converted],
                ['label' => 'Total', 'value' => (int) $row->total],
            ],
        ];
    }

    public function overview(?User $viewer = null): array
    {
        $this->viewer = $viewer;
        $monthStart = now(business_timezone())->startOfMonth()->utc();
        $leadTotal = $this->leadQuery()->count();
        $billingEnabled = $this->billingEnabled();
        $ticketEnabled = $this->ticketEnabled();
        $ordersEnabled = $this->can('ecommerce-orders');
        $followUpCounts = $this->followUpDashboard();
        $convertedLeads = $this->leadQuery()
            ->where(function ($query): void {
                $query->whereNotNull('converted_at')->orWhereIn('status', ['converted', 'won']);
            })
            ->count();
        $defaultLeadStatus = $this->defaultLeadStatus();

        return [
            'meta' => ['default_lead_status' => $defaultLeadStatus, 'generated_at' => now()->toISOString()],
            'widgets' => [
                'leads' => $this->can('crm-leads'),
                'follow_ups' => $this->can('crm-follow-ups'),
                'customers' => $this->can('crm-customers'),
                'billing' => $billingEnabled,
                'tickets' => $ticketEnabled,
                'orders' => $ordersEnabled,
            ],
            'totals' => [
                'customers' => $this->customerQuery()->count(),
                'leads' => $leadTotal,
                'new_leads' => $this->leadQuery()->whereNull('converted_at')->where('status', $defaultLeadStatus)->count(),
                'converted_leads' => $convertedLeads,
                'lost_leads' => $this->leadQuery()->where('status', 'lost')->count(),
                'active_leads' => $this->leadQuery()->whereNull('converted_at')->whereNotIn('status', ['converted', 'won', 'lost'])->count(),
                'today_follow_ups' => $followUpCounts['today'],
                'overdue_follow_ups' => $followUpCounts['missed'],
                'open_tickets' => $ticketEnabled ? $this->ticketCount('open') : null,
                'active_staff' => $this->access->canViewAllRecords($this->viewer, 'leads') ? User::query()->where('status', true)->count() : 1,
                'conversion_rate' => $leadTotal > 0 ? round(($convertedLeads / $leadTotal) * 100, 2) : 0,
                'monthly_revenue' => $billingEnabled ? $this->monthlyRevenue($monthStart) : null,
                'proposal_value' => (float) $this->leadQuery()->where('status', 'proposal')->sum('estimated_deal_value'),
                'order_value' => $ordersEnabled ? $this->orderValue($monthStart) : null,
            ],
            'pipeline' => $this->pipelineOverview(),
            'lead_source_analytics' => $this->leadSourceAnalytics(),
            'follow_up_dashboard' => $followUpCounts,
            'recent_activities' => $this->recentActivities(),
            'revenue_analytics' => $billingEnabled ? $this->revenueAnalytics($monthStart) : null,
            'customer_insights' => $this->customerInsights(),
            'ticket_summary' => $ticketEnabled ? $this->ticketSummary() : null,
            'calendar_widget' => $this->calendarWidget(),
        ];
    }

    private function defaultLeadStatus(): string
    {
        $configured = (string) $this->settings->value('general.default_lead_status', 'new');
        $stages = CrmPipelineStage::query()->where('entity_type', 'lead')
            ->where('is_won', false)->where('is_lost', false)->orderBy('sort_order')->pluck('key');

        return $stages->contains($configured) ? $configured : ($stages->first() ?: 'new');
    }

    public function calendar(?User $viewer, string $month): array
    {
        $this->viewer = $viewer;
        $monthStart = CarbonImmutable::createFromFormat('!Y-m', $month, business_timezone());
        $rangeStart = $monthStart->startOfWeek(CarbonInterface::SUNDAY);
        $rangeEnd = $rangeStart->addDays(41)->endOfDay();

        return [
            'tasks' => [],
            'follow_ups' => $this->calendarFollowUpsBetween($rangeStart, $rangeEnd, false),
            'meetings' => $this->calendarFollowUpsBetween($rangeStart, $rangeEnd, true),
        ];
    }

    private function pipelineOverview(): array
    {
        $stages = $this->leadPipelineStages();
        $statusMap = [
            'interested' => ['qualified', 'interested'],
            'follow_up' => ['follow_up', 'follow-up'],
            'won' => ['converted', 'won'],
        ];
        $total = max(1, $this->leadQuery()->count());

        return collect($stages)->map(function (array $stage) use ($statusMap, $total): array {
            $key = $stage['key'];
            $statuses = $statusMap[$key] ?? [$key];
            $query = $this->leadQuery()->whereIn('crm_leads.status', $statuses);
            $count = (clone $query)->count();

            return [
                'stage' => $key,
                'label' => $stage['name'],
                'color' => $stage['color'],
                'lead_count' => $count,
                'total_value' => (float) (clone $query)->sum('estimated_deal_value'),
                'conversion_rate' => round(($count / $total) * 100, 2),
                'staff_responsible' => (clone $query)
                    ->join('users', 'crm_leads.assigned_to', '=', 'users.id')
                    ->select('users.id', 'users.name', DB::raw('COUNT(*) as total'))
                    ->groupBy('users.id', 'users.name')
                    ->orderByDesc('total')
                    ->limit(3)
                    ->get(),
            ];
        })->all();
    }

    private function leadPipelineStages(): array
    {
        $stages = CrmPipelineStage::query()
            ->where('entity_type', 'lead')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get(['key', 'name', 'color']);

        if ($stages->isEmpty()) {
            return $this->defaultLeadPipelineStages();
        }

        return $stages->map(fn (CrmPipelineStage $stage): array => [
            'key' => $stage->key,
            'name' => $stage->name,
            'color' => $stage->color ?: '#0ea5e9',
        ])->all();
    }

    private function defaultLeadPipelineStages(): array
    {
        return collect(['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'])
            ->map(fn (string $stage): array => [
                'key' => $stage,
                'name' => str($stage)->replace('_', ' ')->title()->toString(),
                'color' => '#0ea5e9',
            ])
            ->all();
    }

    private function leadSourceAnalytics(): array
    {
        return $this->leadQuery()
            ->selectRaw('COALESCE(source, "unknown") as source')
            ->selectRaw('COUNT(*) as lead_count')
            ->selectRaw('SUM(CASE WHEN status IN ("converted", "won") OR converted_at IS NOT NULL THEN 1 ELSE 0 END) as converted_count')
            ->selectRaw('SUM(CASE WHEN status IN ("converted", "won") OR converted_at IS NOT NULL THEN COALESCE(estimated_deal_value, 0) ELSE 0 END) as won_value')
            ->groupBy(DB::raw('COALESCE(source, "unknown")'))
            ->orderByDesc('lead_count')
            ->limit(10)
            ->get()
            ->map(function ($row): array {
                $leadCount = (int) $row->lead_count;
                $converted = (int) $row->converted_count;

                return [
                    'source' => $row->source,
                    'lead_count' => $leadCount,
                    'converted_count' => $converted,
                    'conversion_rate' => $leadCount > 0 ? round(($converted / $leadCount) * 100, 2) : 0,
                    'revenue_generated' => (float) $row->won_value,
                ];
            })
            ->all();
    }

    private function followUpDashboard(): array
    {
        return [
            'today' => $this->ongoingFollowUpQuery()
                ->where('follow_up_at', '>=', TimezoneDateTime::startOfDay())
                ->where('follow_up_at', '<', TimezoneDateTime::startOfDay(now(business_timezone())->addDay()->toDateString()))
                ->count(),
            'missed' => $this->ongoingFollowUpQuery()->where('follow_up_at', '<', now())->count(),
            'upcoming' => $this->settings->scopeUpcomingFollowUps($this->ongoingFollowUpQuery())->count(),
            'upcoming_days' => $this->settings->upcomingFollowUpDays(),
            'completed' => $this->followUpStatuses->scopeCompleted($this->followUpQuery())->count(),
            'staff_wise' => $this->followUpQuery()
                ->leftJoin('users', 'crm_follow_ups.assigned_to', '=', 'users.id')
                ->selectRaw('COALESCE(users.name, "Unassigned") as staff')
                ->selectRaw('COUNT(*) as total')
                ->where('follow_up_at', '>=', TimezoneDateTime::startOfDay(now(business_timezone())->subDays(30)->toDateString()))
                ->groupBy(DB::raw('COALESCE(users.name, "Unassigned")'))
                ->orderByDesc('total')
                ->limit(8)
                ->get(),
            'recent_notes' => $this->followUpQuery()
                ->whereNotNull('result')
                ->latest('updated_at')
                ->limit(6)
                ->get(['id', 'follow_up_type', 'status', 'result', 'updated_at']),
        ];
    }

    private function recentActivities(): array
    {
        return collect()
            ->merge($this->activityRows($this->leadQuery()->latest()->limit(5)->get(), 'New lead created', 'name'))
            ->merge($this->activityRows($this->customerQuery()->latest()->limit(5)->get(), 'Customer created', 'name'))
            ->merge($this->activityRows($this->followUpQuery()->whereNotNull('result')->latest('updated_at')->limit(5)->get(), 'Follow-up updated', 'follow_up_type', 'updated_at'))
            ->sortByDesc('at')
            ->values()
            ->take(7)
            ->all();
    }

    private function revenueAnalytics($monthStart): array
    {
        return [
            'today_revenue' => $this->paymentSum(TimezoneDateTime::startOfDay()),
            'monthly_revenue' => $this->monthlyRevenue($monthStart),
            'pending_payments' => $this->orderPendingPayments(),
            'top_customers' => $this->topOrderCustomers(),
            'graph' => $this->monthlyRevenueGraph(),
        ];
    }

    private function customerInsights(): array
    {
        return [
            'new_customers' => $this->customerQuery()->where('created_at', '>=', now()->subDays(30))->count(),
            'vip_customers' => $this->customerQuery()->whereJsonContains('tags', 'vip')->count(),
            'total_customers' => $this->customerQuery()->count(),
            'inactive_customers' => $this->customerQuery()->where('status', 'inactive')->count(),
        ];
    }

    private function ticketSummary(): array
    {
        return [
            'enabled' => $this->ticketEnabled(),
            'open_tickets' => $this->ticketCount('open'),
            'urgent_tickets' => $this->ticketCount('urgent'),
        ];
    }

    private function calendarWidget(): array
    {
        $now = now();
        $todayStart = TimezoneDateTime::startOfDay();
        $upcomingEnd = $now->copy()->addDays(14);

        return [
            'tasks' => [],
            'follow_ups' => $this->ongoingFollowUpQuery()
                ->with(['assignedStaff:id,name,email', 'related'])
                ->where('follow_up_type', '!=', 'meeting')
                ->whereBetween('follow_up_at', [$todayStart, $upcomingEnd])
                ->orderBy('follow_up_at')
                ->limit(20)
                ->get(['id', 'follow_up_type', 'related_type', 'related_id', 'follow_up_at', 'description', 'status', 'assigned_to'])
                ->map(fn (CrmFollowUp $followUp): array => $this->calendarFollowUp($followUp, 'Follow-up'))
                ->values()
                ->all(),
            'meetings' => $this->ongoingFollowUpQuery()
                ->with(['assignedStaff:id,name,email', 'related'])
                ->where('follow_up_type', 'meeting')
                ->whereBetween('follow_up_at', [$todayStart, $upcomingEnd])
                ->orderBy('follow_up_at')
                ->limit(20)
                ->get(['id', 'follow_up_type', 'related_type', 'related_id', 'follow_up_at', 'description', 'status', 'assigned_to'])
                ->map(fn (CrmFollowUp $followUp): array => $this->calendarFollowUp($followUp, 'Meeting'))
                ->values()
                ->all(),
            'today' => $this->ongoingFollowUpQuery()->whereBetween('follow_up_at', [TimezoneDateTime::startOfDay(), TimezoneDateTime::endOfDay()])->count(),
            'overdue' => $this->ongoingFollowUpQuery()->where('follow_up_at', '<', $now)->count(),
            'upcoming' => $this->ongoingFollowUpQuery()->whereBetween('follow_up_at', [$now, $upcomingEnd])->count(),
        ];
    }

    private function calendarFollowUpsBetween(
        CarbonInterface $start,
        CarbonInterface $end,
        bool $meetings
    ): array {
        $query = $this->followUpQuery()
            ->with(['assignedStaff:id,name,email', 'related'])
            ->whereBetween('follow_up_at', [$start->copy()->utc(), $end->copy()->utc()]);

        $meetings
            ? $query->where('follow_up_type', 'meeting')
            : $query->where('follow_up_type', '!=', 'meeting');

        return $query
            ->orderBy('follow_up_at')
            ->get([
                'id',
                'follow_up_type',
                'related_type',
                'related_id',
                'follow_up_at',
                'description',
                'status',
                'result',
                'next_follow_up_at',
                'completed_at',
                'metadata',
                'remind_at',
                'reminder_offset_minutes',
                'reminder_channels',
                'assigned_to',
            ])
            ->map(fn (CrmFollowUp $followUp): array => $this->calendarFollowUp(
                $followUp,
                $meetings ? 'Meeting' : 'Follow-up'
            ))
            ->values()
            ->all();
    }

    private function calendarFollowUp(CrmFollowUp $followUp, string $type): array
    {
        $related = $this->relatedSummary($followUp->related);

        return [
            'id' => $followUp->id,
            'follow_up_type' => $followUp->follow_up_type,
            'type_label' => $type,
            'follow_up_at' => optional($followUp->follow_up_at)->toISOString(),
            'description' => $followUp->description,
            'status' => $followUp->status,
            'result' => $followUp->result,
            'next_follow_up_at' => optional($followUp->next_follow_up_at)->toISOString(),
            'completed_at' => optional($followUp->completed_at)->toISOString(),
            'metadata' => $followUp->metadata ?? [],
            'remind_at' => optional($followUp->remind_at)->toISOString(),
            'reminder_offset_minutes' => $followUp->reminder_offset_minutes,
            'reminder_channels' => $followUp->reminder_channels,
            'assigned_to' => $followUp->assigned_to,
            'priority' => $related['priority'] ?? null,
            'assigned_staff' => $this->staffSummary($followUp->assignedStaff),
            'related' => $related,
            'contact' => $related['contact'] ?? null,
        ];
    }

    private function relatedSummary(?Model $record): ?array
    {
        if (! $record) {
            return null;
        }

        if ($record instanceof CrmLead) {
            return [
                'entity' => 'lead',
                'id' => $record->id,
                'label' => $record->name ?: $record->subject ?: 'Lead #'.$record->id,
                'lead_code' => $record->lead_code,
                'secondary' => $record->company_name,
                'priority' => $record->priority,
                'status' => $record->status,
                'contact' => [
                    'email' => $record->email,
                    'phone' => $record->phone,
                ],
            ];
        }

        if ($record instanceof CrmCustomer) {
            return [
                'entity' => 'customer',
                'id' => $record->id,
                'label' => $record->name ?: 'Customer #'.$record->id,
                'customer_code' => $record->customer_code,
                'secondary' => $record->company_name,
                'priority' => $record->priority,
                'status' => $record->status,
                'contact' => [
                    'email' => $record->email,
                    'phone' => $record->phone,
                ],
            ];
        }

        return [
            'entity' => class_basename($record),
            'id' => $record->getKey(),
            'label' => 'Record #'.$record->getKey(),
            'secondary' => null,
            'priority' => null,
            'status' => null,
            'contact' => null,
        ];
    }

    private function staffSummary(?User $staff): ?array
    {
        if (! $staff) {
            return null;
        }

        return [
            'id' => $staff->id,
            'name' => $staff->name,
            'email' => $staff->email,
        ];
    }

    private function activityRows(Collection $rows, string $action, string $labelField, string $dateField = 'created_at'): Collection
    {
        return $rows->map(fn ($row): array => [
            'id' => $row->id,
            'action' => $action,
            'label' => $row->{$labelField} ?: $action,
            'at' => optional($row->{$dateField})->toISOString(),
        ]);
    }

    private function leadQuery(): Builder
    {
        $query = CrmLead::query();
        if (! $this->can('crm-leads')) {
            $query->whereRaw('1 = 0');
        }
        $this->access->scopeToVisibleRecords($query, 'leads', $this->viewer);

        return $query;
    }

    private function customerQuery(): Builder
    {
        $query = CrmCustomer::query();
        if (! $this->can('crm-customers')) {
            $query->whereRaw('1 = 0');
        }
        $this->access->scopeToVisibleRecords($query, 'customers', $this->viewer);

        return $query;
    }

    private function followUpQuery(): Builder
    {
        $query = CrmFollowUp::query();
        if (! $this->can('crm-follow-ups') && ! $this->can('crm-calendar')) {
            $query->whereRaw('1 = 0');
        }
        $this->access->scopeToVisibleRecords($query, 'follow-ups', $this->viewer);

        return $query;
    }

    private function ongoingFollowUpQuery(): Builder
    {
        return $this->followUpStatuses->scopeOngoing($this->followUpQuery());
    }

    private function can(string $permission): bool
    {
        return $this->viewer?->isSuperAdmin() === true || $this->viewer?->hasPermission($permission) === true;
    }

    private function moduleEnabled(string $slug): bool
    {
        return app(PackageStatusService::class)->isRuntimeAllowed($slug);
    }

    private function moduleEnabledAny(array $slugs): bool
    {
        return collect($slugs)->contains(
            fn (string $slug): bool => app(PackageStatusService::class)->isRuntimeAllowed($slug)
        );
    }

    private function billingEnabled(): bool
    {
        return $this->can('transactions') && $this->can('ecommerce-orders') && $this->moduleEnabledAny([
            'billing',
            'invoice',
            'invoice-management',
            'payment-tracking',
            'payment-history',
        ]);
    }

    private function ticketEnabled(): bool
    {
        return $this->can('support-tickets-list') && class_exists(SupportTicket::class)
            && Schema::hasTable('support_tickets') && $this->moduleEnabledAny([
            'ticket',
            'tickets',
            'support-ticket',
            'support-tickets',
        ]);
    }

    private function monthlyRevenue($monthStart): float
    {
        if (! $this->billingEnabled()) {
            return 0;
        }

        return $this->paymentSum($monthStart);
    }

    private function paymentSum($from): float
    {
        if (! $this->billingEnabled()) {
            return 0;
        }

        return (float) PaymentTransaction::query()
            ->where('direction', 'credit')
            ->where('status', 'completed')
            ->where('paid_at', '>=', $from)
            ->sum('amount');
    }

    private function monthlyRevenueGraph(): array
    {
        if (! $this->billingEnabled()) {
            return [];
        }

        $from = TimezoneDateTime::startOfDay(now(business_timezone())->subDays(29)->toDateString());
        $localPaidAt = TimezoneDateTime::localSql('paid_at', $from, now());

        return PaymentTransaction::query()
            ->selectRaw("DATE({$localPaidAt}) as date")
            ->selectRaw('COALESCE(SUM(amount), 0) as total')
            ->where('direction', 'credit')
            ->where('status', 'completed')
            ->where('paid_at', '>=', $from)
            ->groupBy('date')
            ->orderBy('date')
            ->get()
            ->toArray();
    }

    /** Gross value of store orders placed since $monthStart, cancelled orders excluded. */
    private function orderValue($monthStart): float
    {
        return (float) EcommerceOrder::query()
            ->where('created_at', '>=', $monthStart)
            ->where('order_status', '!=', 'cancelled')
            ->sum('grand_total');
    }

    /** Value of open orders that are not yet paid. */
    private function orderPendingPayments(): float
    {
        if (! $this->billingEnabled()) {
            return 0;
        }

        return (float) EcommerceOrder::query()
            ->where('payment_status', '!=', 'paid')
            ->where('order_status', '!=', 'cancelled')
            ->sum('grand_total');
    }

    private function topOrderCustomers(): array
    {
        if (! $this->can('ecommerce-orders')) {
            return [];
        }

        return EcommerceOrder::query()
            ->select('customer_name', 'customer_email')
            ->selectRaw('COUNT(*) as orders')
            ->selectRaw('COALESCE(SUM(grand_total), 0) as value')
            ->where('order_status', '!=', 'cancelled')
            ->groupBy('customer_name', 'customer_email')
            ->orderByDesc('value')
            ->limit(5)
            ->get()
            ->toArray();
    }

    private function ticketCount(string $status): int
    {
        if (! $this->ticketEnabled()) {
            return 0;
        }

        $query = SupportTicket::query()->visibleTo($this->viewer)->whereNotIn('status', ['resolved', 'closed']);

        return match ($status) {
            'urgent' => (int) $query->where('priority', 'urgent')->count(),
            default => (int) $query->count(),
        };
    }
}
