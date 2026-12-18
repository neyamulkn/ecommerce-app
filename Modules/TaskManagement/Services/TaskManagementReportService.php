<?php

namespace Modules\TaskManagement\Services;

use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

class TaskManagementReportService
{
    public function __construct(private readonly TaskManagementTaskQueryService $tasks) {}

    public function staffOverview(array $filters, ?User $viewer): array
    {
        if (! $viewer) {
            throw new AuthorizationException('Sign in to view task performance.');
        }

        $tasks = $this->tasks->visibleQuery($viewer)->whereNull('parent_id');
        if ($range = $this->resolveReportDateRange($filters)) {
            $tasks->whereBetween('created_at', $range);
        }

        $totals = $this->staffPerformanceQuery($tasks);
        $rows = DB::query()->fromSub($totals->reorder(), 'workload')
            ->join('users', 'users.id', '=', 'workload.assigned_to')
            ->where('users.user_type', 'admin')
            ->when(! $this->tasks->canManageAll($viewer), fn ($query) => $query->where('users.id', $viewer->id))
            ->when(filled($filters['search'] ?? null), function ($query) use ($filters): void {
                $search = '%'.trim($filters['search']).'%';
                $query->where(fn ($query) => $query->where('users.name', 'like', $search)->orWhere('users.email', 'like', $search));
            })
            ->select(['users.id', 'users.name', 'users.email', 'workload.total', 'workload.completed_total as completed', 'workload.open_total as open', 'workload.overdue_total as overdue'])
            ->orderByDesc('workload.total')->orderBy('users.id')
            ->paginate($filters['per_page'] ?? 15);

        return [
            'items' => $rows->getCollection()->map(fn ($row): array => [
                'id' => (int) $row->id, 'name' => $row->name, 'email' => $row->email,
                'total' => (int) $row->total, 'completed' => (int) $row->completed,
                'open' => (int) $row->open, 'overdue' => (int) $row->overdue,
                'completion_rate' => $row->total > 0 ? round($row->completed * 100 / $row->total, 1) : 0,
            ])->all(),
            'meta' => [
                'current_page' => $rows->currentPage(), 'last_page' => $rows->lastPage(),
                'per_page' => $rows->perPage(), 'total' => $rows->total(),
            ],
        ];
    }

    public function staffDetails(User $staff, array $filters, ?User $viewer): array
    {
        if (! $viewer || (! $this->tasks->canManageAll($viewer) && $viewer->id !== $staff->id)) {
            throw new AuthorizationException('You can only view your own task performance.');
        }

        $query = $this->tasks->staffAssignedQuery($staff, $viewer);
        $range = $this->resolveReportDateRange($filters);
        if ($range) {
            $query->whereBetween('created_at', $range);
        }

        $counts = (clone $query)->selectRaw("COUNT(*) as total,
            SUM(status = 'completed') as completed,
            SUM(status = 'in_progress') as in_progress,
            SUM(status = 'cancelled') as cancelled,
            SUM(status NOT IN ('completed', 'cancelled')) as open,
            SUM(status NOT IN ('completed', 'cancelled') AND deadline_at < ?) as overdue,
            SUM(status = 'completed' AND completed_at IS NOT NULL AND deadline_at IS NOT NULL) as timed_completed,
            SUM(status = 'completed' AND completed_at <= deadline_at) as on_time,
            AVG(CASE WHEN status = 'completed' AND completed_at >= created_at
                THEN TIMESTAMPDIFF(SECOND, created_at, completed_at) END) as avg_seconds", [now()])->first();

        $list = clone $query;
        match ($filters['scope'] ?? 'open') {
            'open' => $list->whereNotIn('status', ['completed', 'cancelled']),
            'completed' => $list->where('status', 'completed'),
            'cancelled' => $list->where('status', 'cancelled'),
            'overdue' => $list->whereNotIn('status', ['completed', 'cancelled'])->where('deadline_at', '<', now()),
            default => $list,
        };
        $items = $list->select(['id', 'title', 'status', 'priority', 'deadline_at', 'completed_at', 'created_at'])
            ->latest('created_at')->orderByDesc('id')->paginate($filters['per_page'] ?? 10);

        return [
            'staff' => $staff->only(['id', 'name', 'email']),
            'summary' => [
                'assigned' => (int) $counts->total,
                'completed' => (int) $counts->completed,
                'in_progress' => (int) $counts->in_progress,
                'open' => (int) $counts->open,
                'cancelled' => (int) $counts->cancelled,
                'overdue' => (int) $counts->overdue,
                'on_time_rate' => $counts->timed_completed > 0 ? round($counts->on_time * 100 / $counts->timed_completed, 1) : null,
                'avg_completion_days' => $counts->avg_seconds !== null ? round($counts->avg_seconds / 86400, 1) : null,
            ],
            'tasks' => [
                'items' => $items->items(),
                'meta' => [
                    'current_page' => $items->currentPage(), 'last_page' => $items->lastPage(),
                    'per_page' => $items->perPage(), 'total' => $items->total(),
                ],
            ],
        ];
    }

    public function reports(array $filters = [], ?User $user = null): array
    {
        $baseQuery = $this->tasks->visibleQuery($user)->whereNull('parent_id');
        $query = $this->applyReportFilters(clone $baseQuery, $filters);
        $today = now(business_timezone())->toDateString();
        $openStatuses = ['completed', 'cancelled'];
        $total = (clone $query)->count();
        $completed = (clone $query)->where('status', 'completed')->count();
        $averageCompletionDays = (clone $query)
            ->whereNotNull('completed_at')
            ->whereNotNull('created_at')
            ->selectRaw('AVG(TIMESTAMPDIFF(HOUR, created_at, completed_at)) as avg_hours')
            ->value('avg_hours');

        return [
            'summary' => [
                'total' => $total,
                'open' => (clone $query)->whereNotIn('status', $openStatuses)->count(),
                'completed' => $completed,
                'due_today' => (clone $query)->whereBetween('deadline_at', [TimezoneDateTime::startOfDay($today), TimezoneDateTime::endOfDay($today)])->whereNotIn('status', $openStatuses)->count(),
                'upcoming' => (clone $query)->where('deadline_at', '>', TimezoneDateTime::endOfDay($today))->whereNotIn('status', $openStatuses)->count(),
                'overdue' => (clone $query)->where('deadline_at', '<', now())->whereNotIn('status', $openStatuses)->count(),
                'unassigned' => (clone $query)->whereNull('assigned_to')->count(),
                'completion_rate' => $total > 0 ? round(($completed / $total) * 100, 1) : 0,
                'active_staff' => (clone $query)->whereNotNull('assigned_to')->distinct('assigned_to')->count('assigned_to'),
                'avg_completion_days' => $averageCompletionDays ? round(((float) $averageCompletionDays) / 24, 1) : 0,
            ],
            'meta' => [
                'generated_at' => now()->toISOString(),
            ],
            'filters' => $this->reportFilterOptions(clone $baseQuery),
            'status_breakdown' => $this->countByField((clone $query), 'status'),
            'related_breakdown' => $this->countByField((clone $query), 'related_type'),
            'staff_performance' => $this->staffPerformance((clone $query), 7),
            'staff_performance_full' => $this->staffPerformance((clone $query), null),
            'completion_trend' => $this->completionTrend((clone $query)),
            'completion_trend_meta' => $this->completionTrendMeta((clone $query)),
        ];
    }

    private function applyReportFilters(Builder $query, array $filters): Builder
    {
        $dateRange = $this->resolveReportDateRange($filters);

        return $query
            ->when(filled($filters['assigned_to'] ?? null), fn (Builder $builder) => $builder->where(fn (Builder $nested) => $nested
                ->where('assigned_to', $filters['assigned_to'])
                ->orWhereHas('assignees', fn (Builder $assignees) => $assignees->where('user_id', $filters['assigned_to']))))
            ->when(filled($filters['status'] ?? null), fn (Builder $builder) => $builder->where('status', $filters['status']))
            ->when(filled($filters['source'] ?? null), function (Builder $builder) use ($filters): void {
                $source = (string) $filters['source'];

                if ($source === 'none') {
                    $builder->whereNull('related_type');

                    return;
                }

                $builder->where('related_type', $source);
            })
            ->when($dateRange, function (Builder $builder) use ($dateRange): void {
                [$start, $end] = $dateRange;
                $builder->whereNotNull('deadline_at')
                    ->whereBetween('deadline_at', [$start, $end]);
            });
    }

    private function countByField(Builder $query, string $field): array
    {
        return $query
            ->selectRaw("COALESCE({$field}, 'none') as name, COUNT(*) as total")
            ->groupBy(DB::raw("COALESCE({$field}, 'none')"))
            ->orderByDesc('total')
            ->limit(8)
            ->get()
            ->map(fn ($row): array => [
                'name' => (string) $row->name,
                'total' => (int) $row->total,
            ])
            ->all();
    }

    private function staffPerformanceQuery(Builder $query): QueryBuilder
    {
        $assignments = DB::table('task_management_tasks')
            ->selectRaw('id as task_id, assigned_to as staff_id')
            ->whereNotNull('assigned_to')
            ->union(DB::table('task_management_task_assignees')->select(['task_id', 'user_id as staff_id']));
        return DB::query()
            ->fromSub($query->select(['id', 'status', 'deadline_at'])->reorder(), 'tasks')
            ->leftJoinSub($assignments, 'assignments', 'assignments.task_id', '=', 'tasks.id')
            ->selectRaw("
                COALESCE(assignments.staff_id, 0) as assigned_to,
                COUNT(*) as total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_total,
                SUM(CASE WHEN status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as open_total,
                SUM(CASE WHEN deadline_at < ? AND status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as overdue_total
            ", [now()])
            ->groupBy(DB::raw('COALESCE(assignments.staff_id, 0)'))
            ->orderByDesc('total');
    }

    private function staffPerformance(Builder $query, ?int $limit = 7): array
    {
        $items = $this->staffPerformanceQuery($query);

        if ($limit !== null) {
            $items->limit($limit);
        }

        $items = $items->get();
        $staffNames = User::query()
            ->whereIn('id', $items->pluck('assigned_to')->filter()->all())
            ->pluck('name', 'id');

        return $items->map(fn ($row): array => [
            'user_id' => $row->assigned_to ? (int) $row->assigned_to : null,
            'name' => $row->assigned_to ? (string) ($staffNames[$row->assigned_to] ?? "Staff #{$row->assigned_to}") : 'Unassigned',
            'total' => (int) $row->total,
            'completed' => (int) $row->completed_total,
            'open' => (int) $row->open_total,
            'overdue' => (int) $row->overdue_total,
        ])->all();
    }

    private function completionTrend(Builder $query): array
    {
        $startDate = now(business_timezone())->subDays(6)->startOfDay();
        $localCompletedAt = TimezoneDateTime::localSql('completed_at', $startDate, now());
        $rows = $query
            ->whereNotNull('completed_at')
            ->where('completed_at', '>=', $startDate->copy()->utc())
            ->selectRaw("DATE({$localCompletedAt}) as day, COUNT(*) as total")
            ->groupBy('day')
            ->orderBy('day')
            ->get()
            ->keyBy('day');

        return collect(range(0, 6))
            ->map(function (int $offset) use ($rows, $startDate): array {
                $date = $startDate->copy()->addDays($offset)->toDateString();
                $row = $rows->get($date);

                return [
                    'date' => $date,
                    'total' => (int) ($row->total ?? 0),
                ];
            })
            ->all();
    }

    private function completionTrendMeta(Builder $query): array
    {
        $currentStart = TimezoneDateTime::startOfDay(now(business_timezone())->subDays(6)->toDateString());
        $currentEnd = TimezoneDateTime::endOfDay();
        $previousStart = TimezoneDateTime::startOfDay(now(business_timezone())->subDays(13)->toDateString());
        $previousEnd = TimezoneDateTime::endOfDay(now(business_timezone())->subDays(7)->toDateString());
        $currentTotal = (clone $query)
            ->whereNotNull('completed_at')
            ->whereBetween('completed_at', [$currentStart, $currentEnd])
            ->count();
        $previousTotal = (clone $query)
            ->whereNotNull('completed_at')
            ->whereBetween('completed_at', [$previousStart, $previousEnd])
            ->count();
        $changePercent = $previousTotal > 0
            ? round((($currentTotal - $previousTotal) / $previousTotal) * 100, 1)
            : ($currentTotal > 0 ? 100.0 : 0.0);

        return [
            'window_days' => 7,
            'current_total' => $currentTotal,
            'previous_total' => $previousTotal,
            'change_percent' => $changePercent,
        ];
    }

    private function reportFilterOptions(Builder $query): array
    {
        $statusOptions = $this->countByField(clone $query, 'status');
        $sourceOptions = $this->countByField(clone $query, 'related_type');
        $staffItems = (clone $query)
            ->selectRaw('COALESCE(assigned_to, 0) as assigned_to, COUNT(*) as total')
            ->groupBy(DB::raw('COALESCE(assigned_to, 0)'))
            ->orderByRaw('CASE WHEN assigned_to = 0 THEN 1 ELSE 0 END')
            ->orderByDesc('total')
            ->get();
        $staffNames = User::query()
            ->whereIn('id', $staffItems->pluck('assigned_to')->filter()->all())
            ->pluck('name', 'id');

        return [
            'date_range_options' => [
                ['value' => 'today', 'label' => 'Today'],
                ['value' => 'last_7_days', 'label' => 'Last 7 days'],
                ['value' => 'last_30_days', 'label' => 'Last 30 days'],
                ['value' => 'last_90_days', 'label' => 'Last 90 days'],
                ['value' => 'this_month', 'label' => 'This month'],
                ['value' => 'custom', 'label' => 'Custom range'],
            ],
            'status_options' => collect($statusOptions)->map(fn (array $item): array => [
                'value' => $item['name'],
                'label' => $item['name'],
                'total' => $item['total'],
            ])->values()->all(),
            'source_options' => collect($sourceOptions)->map(fn (array $item): array => [
                'value' => $item['name'],
                'label' => $item['name'],
                'total' => $item['total'],
            ])->values()->all(),
            'staff_options' => $staffItems->map(fn ($row): array => [
                'value' => (int) $row->assigned_to,
                'label' => $row->assigned_to ? (string) ($staffNames[$row->assigned_to] ?? "Staff #{$row->assigned_to}") : 'Unassigned',
                'total' => (int) $row->total,
            ])->values()->all(),
        ];
    }

    private function resolveReportDateRange(array $filters): ?array
    {
        return TimezoneDateTime::reportRange($filters, business_timezone());
    }
}
