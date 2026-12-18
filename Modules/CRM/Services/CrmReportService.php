<?php

namespace Modules\CRM\Services;

use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmPipelineStage;

class CrmReportService
{
    public function __construct(
        private readonly CrmRecordAccessService $access,
        private readonly CrmFollowUpStatusService $followUpStatuses,
        private readonly CrmSettingsService $settings,
    ) {}

    public function reports(array $filters, ?User $viewer): array
    {
        $canViewAll = $viewer?->isSuperAdmin() === true
            || $viewer?->hasPermission('crm-leads-view-all') === true;

        $nonDateQuery = $this->applyNonDateFilters(CrmLead::query(), $filters, $viewer, $canViewAll);
        $baseQuery = $this->applyDateFilter(clone $nonDateQuery, $filters);

        $total = (clone $baseQuery)->count();
        $active = (clone $baseQuery)->whereNull('converted_at')->whereNotIn('status', ['converted', 'won', 'lost'])->count();
        $converted = (clone $baseQuery)->where(fn (Builder $q) => $q->whereNotNull('converted_at')->orWhereIn('status', ['converted', 'won']))->count();
        $lost = (clone $baseQuery)->where(fn (Builder $q) => $q->whereNotNull('lost_at')->orWhere('status', 'lost'))->count();

        $avgConversionDays = (clone $baseQuery)
            ->whereNotNull('converted_at')
            ->selectRaw('AVG(TIMESTAMPDIFF(DAY, created_at, converted_at)) as avg_days')
            ->value('avg_days');

        return [
            'summary' => [
                'total_leads' => $total,
                'active_leads' => $active,
                'converted_leads' => $converted,
                'lost_leads' => $lost,
                'conversion_rate' => $total > 0 ? round(($converted / $total) * 100, 1) : 0,
                'pipeline_value' => round((float) (clone $baseQuery)->whereNull('converted_at')->whereNotIn('status', ['converted', 'won', 'lost'])->sum('estimated_deal_value'), 2),
                'won_value' => round((float) (clone $baseQuery)->where(fn (Builder $q) => $q->whereNotNull('converted_at')->orWhereIn('status', ['converted', 'won']))->sum('estimated_deal_value'), 2),
                'avg_conversion_days' => $avgConversionDays ? max(0, round((float) $avgConversionDays, 1)) : 0,
                'avg_lead_score' => round((float) (clone $baseQuery)->avg('lead_score'), 1),
                'customers_gained' => (clone $baseQuery)->whereNotNull('customer_id')->count(),
            ],
            'meta' => [
                'generated_at' => now()->toISOString(),
                'date_basis' => 'lead_created_at',
            ],
            'filters' => $this->reportFilterOptions($viewer, $canViewAll),
            'lead_trend' => $this->leadTrend(clone $nonDateQuery, $filters),
            'lead_trend_meta' => $this->leadTrendMeta(clone $nonDateQuery, $filters),
            'status_breakdown' => $this->statusBreakdown(clone $baseQuery),
            'priority_breakdown' => $this->countByField(clone $baseQuery, 'priority'),
            'lost_reason_breakdown' => $this->countByField(
                (clone $baseQuery)->where(fn (Builder $q) => $q->whereNotNull('lost_at')->orWhere('status', 'lost')),
                'lost_reason'
            ),
            'source_performance' => $this->sourcePerformance(clone $baseQuery),
            'pipeline' => $this->pipelineOverview(clone $baseQuery),
            'staff_performance' => $this->staffPerformance(clone $baseQuery, $canViewAll, $viewer, 10),
            'follow_up_report' => $this->followUpReport($viewer),
            'follow_up_staff' => $this->followUpStaffReport($viewer),
        ];
    }

    public function staffPerformancePage(array $filters, ?User $viewer): array
    {
        $canViewAll = $viewer?->isSuperAdmin() === true
            || $viewer?->hasPermission('crm-leads-view-all') === true;
        $baseQuery = $this->applyDateFilter(
            $this->applyNonDateFilters(CrmLead::query(), $filters, $viewer, $canViewAll),
            $filters
        );
        $rows = collect($this->staffPerformance(clone $baseQuery, $canViewAll, $viewer, null));
        $search = str((string) ($filters['search'] ?? ''))->trim()->lower()->toString();

        if ($search !== '') {
            $rows = $rows->filter(fn (array $row): bool => str_contains(
                str($row['name'].' '.$row['email'])->lower()->toString(),
                $search
            ));
        }

        $sortBy = (string) ($filters['sort_by'] ?? 'conversion_count');
        $descending = (string) ($filters['sort_direction'] ?? 'desc') === 'desc';
        $rows = $rows->sortBy(
            fn (array $row) => $sortBy === 'name'
                ? str($row[$sortBy] ?? '')->lower()->toString()
                : (float) ($row[$sortBy] ?? 0),
            SORT_REGULAR,
            $descending
        )->values();

        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = (int) ($filters['per_page'] ?? 20);
        $paginator = new LengthAwarePaginator(
            $rows->forPage($page, $perPage)->values(),
            $rows->count(),
            $perPage,
            $page,
            ['path' => LengthAwarePaginator::resolveCurrentPath()]
        );
        $assigned = (int) $rows->sum('leads_handled');
        $converted = (int) $rows->sum('conversion_count');

        return [
            'items' => $paginator->items(),
            'meta' => [
                'pagination_type' => 'offset',
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
                'has_more' => $paginator->hasMorePages(),
            ],
            'summary' => [
                'staff_count' => $rows->count(),
                'assigned_leads' => $assigned,
                'converted_leads' => $converted,
                'conversion_rate' => $assigned > 0 ? round(($converted / $assigned) * 100, 1) : 0,
                'completed_follow_ups' => (int) $rows->sum('completed_follow_ups'),
                'overdue_follow_ups' => (int) $rows->sum('overdue_follow_ups'),
                'won_value' => round((float) $rows->sum('won_value'), 2),
            ],
        ];
    }

    public function staffPerformanceDetails(User $staff, array $filters, ?User $viewer): array
    {
        $canViewAll = $viewer?->isSuperAdmin() === true
            || $viewer?->hasPermission('crm-leads-view-all') === true;

        if (! $viewer || (! $canViewAll && (int) $viewer->id !== (int) $staff->id)) {
            throw new AuthorizationException('You can only view your own lead performance.');
        }

        $baseQuery = $this->applyDateFilter(
            CrmLead::query()->where('assigned_to', $staff->id),
            $filters
        );
        $total = (clone $baseQuery)->count();
        $convertedQuery = (clone $baseQuery)
            ->where(fn (Builder $query) => $query->whereNotNull('converted_at')->orWhereIn('status', ['converted', 'won']));
        $lostQuery = (clone $baseQuery)
            ->where(fn (Builder $query) => $query->whereNotNull('lost_at')->orWhere('status', 'lost'));
        $activeQuery = (clone $baseQuery)
            ->whereNull('converted_at')
            ->whereNull('lost_at')
            ->whereNotIn('status', ['converted', 'won', 'lost']);
        $converted = (clone $convertedQuery)->count();
        $leadIds = (clone $baseQuery)->select('crm_leads.id');
        $followUps = $this->visibleFollowUps($viewer)
            ->where('assigned_to', $staff->id)
            ->where('related_type', (new CrmLead)->getMorphClass())
            ->whereIn('related_id', clone $leadIds);
        $scope = (string) ($filters['lead_scope'] ?? 'active');
        $listQuery = match ($scope) {
            'converted' => $convertedQuery,
            'lost' => $lostQuery,
            default => $activeQuery,
        };
        $perPage = (int) ($filters['per_page'] ?? 10);
        $leads = $listQuery
            ->latest('created_at')
            ->paginate($perPage);

        return [
            'staff' => [
                'id' => (int) $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
            ],
            'summary' => [
                'assigned_leads' => $total,
                'active_leads' => (clone $activeQuery)->count(),
                'converted_leads' => $converted,
                'lost_leads' => (clone $lostQuery)->count(),
                'conversion_rate' => $total > 0 ? round(($converted / $total) * 100, 1) : 0,
                'avg_conversion_days' => max(0, round((float) (clone $baseQuery)
                    ->whereNotNull('converted_at')
                    ->selectRaw('AVG(TIMESTAMPDIFF(DAY, created_at, converted_at)) as avg_days')
                    ->value('avg_days'), 1)),
                'won_value' => round((float) (clone $convertedQuery)->sum('estimated_deal_value'), 2),
                'completed_follow_ups' => $this->followUpStatuses->scopeCompleted(clone $followUps)->count(),
                'overdue_follow_ups' => $this->followUpStatuses->scopeOngoing(clone $followUps)
                    ->where('follow_up_at', '<', now())
                    ->count(),
            ],
            'breakdowns' => [
                'status' => $this->countByField(clone $baseQuery, 'status'),
                'source' => $this->countByField(clone $baseQuery, 'source'),
                'priority' => $this->countByField(clone $baseQuery, 'priority'),
            ],
            'lead_scope' => $scope,
            'leads' => [
                'items' => collect($leads->items())->map(fn (CrmLead $lead): array => [
                    'id' => (int) $lead->id,
                    'lead_code' => $lead->lead_code,
                    'name' => $lead->name,
                    'company_name' => $lead->company_name,
                    'email' => $lead->email,
                    'status' => $lead->status,
                    'priority' => $lead->priority,
                    'source' => $lead->source,
                    'estimated_deal_value' => (float) $lead->estimated_deal_value,
                    'follow_up_at' => $lead->follow_up_at?->toISOString(),
                    'created_at' => $lead->created_at?->toISOString(),
                    'converted_at' => $lead->converted_at?->toISOString(),
                    'lost_at' => $lead->lost_at?->toISOString(),
                    'lost_reason' => $lead->lost_reason,
                ])->all(),
                'meta' => [
                    'pagination_type' => 'offset',
                    'current_page' => $leads->currentPage(),
                    'last_page' => $leads->lastPage(),
                    'per_page' => $leads->perPage(),
                    'total' => $leads->total(),
                    'from' => $leads->firstItem(),
                    'to' => $leads->lastItem(),
                    'has_more' => $leads->hasMorePages(),
                ],
            ],
        ];
    }

    private function applyNonDateFilters(Builder $query, array $filters, ?User $viewer, bool $canViewAll): Builder
    {
        return $query
            ->when(! $canViewAll, function (Builder $q) use ($viewer): void {
                $viewer ? $q->where('assigned_to', $viewer->id) : $q->whereRaw('1 = 0');
            })
            ->when($canViewAll && filled($filters['assigned_to'] ?? null), fn (Builder $q) => $q->where('assigned_to', $filters['assigned_to']))
            ->when(filled($filters['source'] ?? null), fn (Builder $q) => $q->where('source', $filters['source']))
            ->when(filled($filters['status'] ?? null), fn (Builder $q) => $q->where('status', $filters['status']))
            ->when(filled($filters['priority'] ?? null), fn (Builder $q) => $q->where('priority', $filters['priority']))
            ->when(filled($filters['interested_module'] ?? null), fn (Builder $q) => $q->interestedIn((string) $filters['interested_module']));
    }

    private function applyDateFilter(Builder $query, array $filters): Builder
    {
        $range = $this->resolveReportDateRange($filters);

        return $query->when($range, function (Builder $q) use ($range): void {
            [$start, $end] = $range;
            $q->whereBetween('created_at', [$start, $end]);
        });
    }

    private function resolveReportDateRange(array $filters): ?array
    {
        return TimezoneDateTime::reportRange($filters, business_timezone());
    }

    private function trendWindow(array $filters): array
    {
        $range = $this->resolveReportDateRange($filters);
        $end = $range
            ? $range[1]->setTimezone(business_timezone())->startOfDay()
            : now(business_timezone())->startOfDay();
        if (($filters['date_range'] ?? null) === 'this_month') {
            $end = now(business_timezone())->startOfDay();
        }

        $start = $range
            ? $range[0]->setTimezone(business_timezone())->startOfDay()
            : $end->copy()->subDays(29);
        $truncated = $start->diffInDays($end) >= 90;
        if ($truncated) {
            $start = $end->copy()->subDays(89);
        }

        return [$start, $end, (int) $start->diffInDays($end) + 1, $truncated];
    }

    private function leadTrend(Builder $nonDateQuery, array $filters): array
    {
        [$startDate, $endDate, $days] = $this->trendWindow($filters);
        $localCreatedAt = TimezoneDateTime::localSql('created_at', $startDate, $endDate->copy()->endOfDay());

        $rows = (clone $nonDateQuery)
            ->whereBetween('created_at', [$startDate->copy()->utc(), $endDate->copy()->endOfDay()->utc()])
            ->selectRaw("DATE({$localCreatedAt}) as day, COUNT(*) as total, COALESCE(SUM(estimated_deal_value), 0) as value")
            ->groupBy('day')
            ->orderBy('day')
            ->get()
            ->keyBy('day');

        return collect(range(0, $days - 1))
            ->map(function (int $offset) use ($rows, $startDate): array {
                $date = $startDate->copy()->addDays($offset)->toDateString();
                $row = $rows->get($date);

                return [
                    'date' => $date,
                    'leads' => (int) ($row->total ?? 0),
                    'value' => round((float) ($row->value ?? 0), 2),
                ];
            })
            ->all();
    }

    private function leadTrendMeta(Builder $nonDateQuery, array $filters): array
    {
        [$startDate, $endDate, $days, $truncated] = $this->trendWindow($filters);
        $currentStart = $startDate->copy()->utc();
        $currentEnd = $endDate->copy()->endOfDay()->utc();
        $previousStart = $startDate->copy()->subDays($days)->utc();
        $previousEnd = $startDate->copy()->subDay()->endOfDay()->utc();

        $currentTotal = (clone $nonDateQuery)->whereBetween('created_at', [$currentStart, $currentEnd])->count();
        $previousTotal = (clone $nonDateQuery)->whereBetween('created_at', [$previousStart, $previousEnd])->count();

        $changePercent = $previousTotal > 0
            ? round((($currentTotal - $previousTotal) / $previousTotal) * 100, 1)
            : ($currentTotal > 0 ? null : 0.0);

        return [
            'window_days' => $days,
            'window_start' => $startDate->toDateString(),
            'window_end' => $endDate->toDateString(),
            'truncated' => $truncated,
            'current_total' => $currentTotal,
            'previous_total' => $previousTotal,
            'change_percent' => $changePercent,
        ];
    }

    private function statusBreakdown(Builder $query): array
    {
        $stages = collect($this->leadPipelineStages())->keyBy('key');

        $counts = $query
            ->selectRaw('COALESCE(status, "unknown") as status')
            ->selectRaw('COUNT(*) as total')
            ->groupBy(DB::raw('COALESCE(status, "unknown")'))
            ->pluck('total', 'status');

        return $counts->map(function ($total, $status) use ($stages): array {
            $stage = $stages->get($status);

            return [
                'name' => (string) $status,
                'label' => $stage['name'] ?? str($status)->replace('_', ' ')->title()->toString(),
                'color' => $stage['color'] ?? '#64748b',
                'total' => (int) $total,
            ];
        })->values()->sortByDesc('total')->values()->all();
    }

    private function countByField(Builder $query, string $field): array
    {
        return $query
            ->selectRaw("COALESCE({$field}, 'unspecified') as name")
            ->selectRaw('COUNT(*) as total')
            ->groupBy(DB::raw("COALESCE({$field}, 'unspecified')"))
            ->orderByDesc('total')
            ->get()
            ->map(fn ($row): array => ['name' => (string) $row->name, 'total' => (int) $row->total])
            ->all();
    }

    private function sourcePerformance(Builder $query): array
    {
        return $query
            ->selectRaw('COALESCE(source, "unknown") as source')
            ->selectRaw('COUNT(*) as lead_count')
            ->selectRaw('SUM(CASE WHEN status IN ("converted", "won") OR converted_at IS NOT NULL THEN 1 ELSE 0 END) as converted_count')
            ->selectRaw('COALESCE(SUM(CASE WHEN status IN ("converted", "won") OR converted_at IS NOT NULL THEN estimated_deal_value ELSE 0 END), 0) as revenue_generated')
            ->groupBy(DB::raw('COALESCE(source, "unknown")'))
            ->orderByDesc('lead_count')
            ->get()
            ->map(function ($row): array {
                $leadCount = (int) $row->lead_count;
                $converted = (int) $row->converted_count;

                return [
                    'source' => $row->source,
                    'lead_count' => $leadCount,
                    'converted_count' => $converted,
                    'conversion_rate' => $leadCount > 0 ? round(($converted / $leadCount) * 100, 1) : 0,
                    'revenue_generated' => round((float) $row->revenue_generated, 2),
                ];
            })
            ->values()
            ->all();
    }

    private function pipelineOverview(Builder $query): array
    {
        $stages = $this->leadPipelineStages();
        $total = max(1, (clone $query)->count());

        return collect($stages)->map(function (array $stage) use ($query, $total): array {
            $stageQuery = (clone $query)->where('status', $stage['key']);
            $count = (clone $stageQuery)->count();

            return [
                'stage' => $stage['key'],
                'label' => $stage['name'],
                'color' => $stage['color'],
                'lead_count' => $count,
                'total_value' => round((float) (clone $stageQuery)->sum('estimated_deal_value'), 2),
                'conversion_rate' => round(($count / $total) * 100, 1),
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
        return collect(['new', 'contacted', 'qualified', 'proposal', 'converted', 'lost'])
            ->map(fn (string $stage): array => [
                'key' => $stage,
                'name' => str($stage)->replace('_', ' ')->title()->toString(),
                'color' => '#0ea5e9',
            ])
            ->all();
    }

    private function staffPerformance(Builder $baseQuery, bool $canViewAll, ?User $viewer, ?int $limit): array
    {
        $leadIds = (clone $baseQuery)->whereNotNull('assigned_to')->select('id');

        if (! (clone $baseQuery)->whereNotNull('assigned_to')->exists()) {
            return [];
        }

        $leadMorphClass = (new CrmLead)->getMorphClass();
        $now = now();
        $relatedFollowUps = $this->visibleFollowUps($viewer)
            ->where('related_type', $leadMorphClass)
            ->whereIn('related_id', clone $leadIds);
        $completedFollowUps = $this->followUpStatuses->scopeCompleted(clone $relatedFollowUps);
        $overdueFollowUps = $this->followUpStatuses->scopeOngoing(clone $relatedFollowUps)->where('follow_up_at', '<', $now);

        $query = User::query()
            ->select('users.id', 'users.name', 'users.email')
            ->selectSub(fn ($q) => $q->from('crm_leads')
                ->selectRaw('COUNT(*)')
                ->whereColumn('crm_leads.assigned_to', 'users.id')
                ->whereIn('crm_leads.id', $leadIds), 'leads_handled')
            ->selectSub(fn ($q) => $q->from('crm_leads')
                ->selectRaw('COUNT(*)')
                ->whereColumn('crm_leads.assigned_to', 'users.id')
                ->whereIn('crm_leads.id', $leadIds)
                ->whereNull('crm_leads.converted_at')
                ->whereNull('crm_leads.lost_at')
                ->whereNotIn('crm_leads.status', ['converted', 'won', 'lost']), 'open_leads')
            ->selectSub(fn ($q) => $q->from('crm_leads')
                ->selectRaw('COUNT(*)')
                ->whereColumn('crm_leads.assigned_to', 'users.id')
                ->whereIn('crm_leads.id', $leadIds)
                ->where(fn ($q) => $q->whereNotNull('crm_leads.converted_at')->orWhereIn('crm_leads.status', ['converted', 'won'])), 'conversion_count')
            ->selectSub(fn ($q) => $q->from('crm_leads')
                ->selectRaw('COUNT(*)')
                ->whereColumn('crm_leads.assigned_to', 'users.id')
                ->whereIn('crm_leads.id', $leadIds)
                ->where(fn ($q) => $q->whereNotNull('crm_leads.lost_at')->orWhere('crm_leads.status', 'lost')), 'lost_count')
            ->selectSub(fn ($q) => $q->from('crm_leads')
                ->selectRaw('COALESCE(SUM(estimated_deal_value), 0)')
                ->whereColumn('crm_leads.assigned_to', 'users.id')
                ->whereIn('crm_leads.id', $leadIds)
                ->where(fn ($q) => $q->whereNotNull('crm_leads.converted_at')->orWhereIn('crm_leads.status', ['converted', 'won'])), 'won_value')
            ->selectSub(fn ($q) => $q->from('crm_leads')
                ->selectRaw('COALESCE(AVG(TIMESTAMPDIFF(DAY, crm_leads.created_at, crm_leads.converted_at)), 0)')
                ->whereColumn('crm_leads.assigned_to', 'users.id')
                ->whereIn('crm_leads.id', $leadIds)
                ->whereNotNull('crm_leads.converted_at'), 'avg_conversion_days')
            ->selectSub((clone $completedFollowUps)->whereColumn('assigned_to', 'users.id')->selectRaw('COUNT(*)'), 'completed_follow_ups')
            ->selectSub((clone $overdueFollowUps)->whereColumn('assigned_to', 'users.id')->selectRaw('COUNT(*)'), 'overdue_follow_ups')
            ->whereIn('users.id', (clone $baseQuery)->whereNotNull('assigned_to')->select('assigned_to')->distinct())
            ->when(! $canViewAll && $viewer, fn ($q) => $q->where('users.id', $viewer->id))
            ->orderByDesc('conversion_count')
            ->orderByDesc('leads_handled');

        if ($limit) {
            $query->limit($limit);
        }

        return $query->get()->map(function ($row): array {
            $handled = (int) $row->leads_handled;
            $converted = (int) $row->conversion_count;

            return [
                'id' => (int) $row->id,
                'name' => $row->name,
                'email' => $row->email,
                'leads_handled' => $handled,
                'open_leads' => (int) $row->open_leads,
                'conversion_count' => $converted,
                'lost_count' => (int) $row->lost_count,
                'conversion_rate' => $handled > 0 ? round(($converted / $handled) * 100, 1) : 0,
                'completed_follow_ups' => (int) $row->completed_follow_ups,
                'overdue_follow_ups' => (int) $row->overdue_follow_ups,
                'avg_conversion_days' => max(0, round((float) $row->avg_conversion_days, 1)),
                'won_value' => round((float) $row->won_value, 2),
            ];
        })->values()->all();
    }

    private function visibleFollowUps(?User $viewer): Builder
    {
        $query = CrmFollowUp::query();
        if (! $viewer?->hasPermission('crm-follow-ups')) {
            return $query->whereRaw('1 = 0');
        }
        $this->access->scopeToVisibleRecords($query, 'follow-ups', $viewer);

        return $query;
    }

    private function followUpReport(?User $viewer): array
    {
        $query = $this->visibleFollowUps($viewer);
        $ongoing = $this->followUpStatuses->scopeOngoing(clone $query);
        $today = now(business_timezone())->toDateString();

        return [
            'today' => (clone $ongoing)->whereBetween('follow_up_at', [TimezoneDateTime::startOfDay($today), TimezoneDateTime::endOfDay($today)])->count(),
            'missed' => (clone $ongoing)->where('follow_up_at', '<', now())->count(),
            'upcoming' => $this->settings->scopeUpcomingFollowUps(clone $ongoing)->count(),
            'upcoming_days' => $this->settings->upcomingFollowUpDays(),
            'completed' => $this->followUpStatuses->scopeCompleted(clone $query)->count(),
        ];
    }

    private function followUpStaffReport(?User $viewer): array
    {
        $base = $this->visibleFollowUps($viewer);
        $ongoing = $this->followUpStatuses->scopeOngoing(clone $base);
        $completed = $this->followUpStatuses->scopeCompleted(clone $base);

        return User::query()->select('users.id', 'users.name')
            ->whereIn('users.id', (clone $base)->whereNotNull('assigned_to')->select('assigned_to')->distinct())
            ->selectSub((clone $base)->whereColumn('assigned_to', 'users.id')->selectRaw('COUNT(*)'), 'assigned_count')
            ->selectSub((clone $ongoing)->whereColumn('assigned_to', 'users.id')->selectRaw('COUNT(*)'), 'ongoing_count')
            ->selectSub((clone $ongoing)->whereColumn('assigned_to', 'users.id')->where('follow_up_at', '<', now())->selectRaw('COUNT(*)'), 'overdue_count')
            ->selectSub((clone $completed)->whereColumn('assigned_to', 'users.id')->selectRaw('COUNT(*)'), 'completed_count')
            ->orderByDesc('overdue_count')->orderByDesc('ongoing_count')->orderByDesc('assigned_count')->orderBy('users.id')
            ->limit(10)->get()
            ->map(fn ($staff): array => [
                'id' => (int) $staff->id,
                'name' => $staff->name,
                'assigned_count' => (int) $staff->assigned_count,
                'ongoing_count' => (int) $staff->ongoing_count,
                'overdue_count' => (int) $staff->overdue_count,
                'completed_count' => (int) $staff->completed_count,
            ])->all();
    }

    private function reportFilterOptions(?User $viewer, bool $canViewAll): array
    {
        $scope = CrmLead::query();

        if (! $canViewAll) {
            $viewer ? $scope->where('assigned_to', $viewer->id) : $scope->whereRaw('1 = 0');
        }

        $sources = (clone $scope)
            ->selectRaw('COALESCE(source, "unknown") as name')
            ->selectRaw('COUNT(*) as total')
            ->groupBy(DB::raw('COALESCE(source, "unknown")'))
            ->orderByDesc('total')
            ->get();

        $statuses = (clone $scope)
            ->selectRaw('COALESCE(status, "unknown") as name')
            ->selectRaw('COUNT(*) as total')
            ->groupBy(DB::raw('COALESCE(status, "unknown")'))
            ->orderByDesc('total')
            ->get();

        $priorities = (clone $scope)
            ->selectRaw('COALESCE(priority, "unspecified") as name')
            ->selectRaw('COUNT(*) as total')
            ->groupBy(DB::raw('COALESCE(priority, "unspecified")'))
            ->orderByDesc('total')
            ->get();

        $staff = $canViewAll
            ? User::query()
                ->join('crm_leads', 'crm_leads.assigned_to', '=', 'users.id')
                ->select('users.id', 'users.name')
                ->selectRaw('COUNT(*) as total')
                ->groupBy('users.id', 'users.name')
                ->orderByDesc('total')
                ->get()
            : collect();

        return [
            'date_range_options' => [
                ['value' => 'today', 'label' => 'Today'],
                ['value' => 'last_7_days', 'label' => 'Last 7 days'],
                ['value' => 'last_30_days', 'label' => 'Last 30 days'],
                ['value' => 'last_90_days', 'label' => 'Last 90 days'],
                ['value' => 'this_month', 'label' => 'This month'],
                ['value' => 'custom', 'label' => 'Custom range'],
            ],
            'source_options' => $sources->map(fn ($r): array => ['value' => $r->name, 'label' => str($r->name)->replace('_', ' ')->title()->toString(), 'total' => (int) $r->total])->values()->all(),
            'status_options' => $statuses->map(fn ($r): array => ['value' => $r->name, 'label' => str($r->name)->replace('_', ' ')->title()->toString(), 'total' => (int) $r->total])->values()->all(),
            'priority_options' => $priorities->map(fn ($r): array => ['value' => $r->name, 'label' => str($r->name)->replace('_', ' ')->title()->toString(), 'total' => (int) $r->total])->values()->all(),
            'staff_options' => $staff->map(fn ($r): array => ['value' => (int) $r->id, 'label' => $r->name, 'total' => (int) $r->total])->values()->all(),
        ];
    }
}
