<?php

namespace Modules\TaskManagement\Services;

use App\Contracts\DashboardSummaryProvider;
use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Modules\TaskManagement\Models\TaskManagementActivityLog;
use Modules\TaskManagement\Models\TaskManagementTask;

class TaskManagementDashboardService implements DashboardSummaryProvider
{
    public function __construct(private readonly TaskManagementTaskQueryService $tasks) {}

    public function quickScopeCounts(array $filters = [], ?User $user = null): array
    {
        $query = $this->tasks->taskListQuery($filters, $user, false);

        return [
            'all' => (clone $query)->count(),
            'mine' => $this->tasks->applyWorkQueue((clone $query), 'assigned_to_me', $user)->count(),
            'today' => $this->tasks->applyWorkQueue((clone $query), 'due_today', $user)->count(),
            'upcoming' => $this->tasks->applyWorkQueue((clone $query), 'upcoming', $user)->count(),
            'overdue' => $this->tasks->applyWorkQueue((clone $query), 'overdue', $user)->count(),
            'completed' => (clone $query)->where('status', 'completed')->count(),
        ];
    }

    public function dashboardSummary(User $user): array
    {
        $row = $this->tasks->visibleQuery($user)
            ->whereNull('parent_id')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as open")
            ->selectRaw("SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress")
            ->selectRaw("SUM(CASE WHEN deadline_at < ? AND status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as overdue", [now()])
            ->first();

        return [
            'primary' => ['label' => 'Open tasks', 'value' => (int) $row->open],
            'metrics' => [
                ['label' => 'In progress', 'value' => (int) $row->in_progress],
                ['label' => 'Overdue', 'value' => (int) $row->overdue, 'attention' => (int) $row->overdue > 0],
                ['label' => 'Total', 'value' => (int) $row->total],
            ],
        ];
    }

    public function currentSnapshot(?User $user = null): array
    {
        $query = $this->tasks->visibleQuery($user)->whereNull('parent_id');
        $openStatuses = ['completed', 'cancelled'];
        $visibleTaskIds = (clone $query)->select('id');
        $recentActivityQuery = TaskManagementActivityLog::query()
            ->with([
                'task:id,title,status,deadline_at',
                'user:id,name,email,photo',
            ])
            ->whereIn('task_id', $visibleTaskIds);
        $recentActivity = (clone $recentActivityQuery)
            ->where('created_at', '>=', now()->subDays(7))
            ->latest('id')
            ->limit(10)
            ->get();
        $recentActivityUsesFallback = false;

        if ($recentActivity->isEmpty()) {
            $recentActivity = (clone $recentActivityQuery)
                ->latest('id')
                ->limit(5)
                ->get();
            $recentActivityUsesFallback = true;
        }

        return [
            'total' => (clone $query)->count(),
            'mine' => $this->tasks->applyWorkQueue((clone $query), 'assigned_to_me', $user)->count(),
            'pending' => (clone $query)->whereIn('status', ['pending', 'todo'])->count(),
            'in_progress' => (clone $query)->where('status', 'in_progress')->count(),
            'completed' => (clone $query)->where('status', 'completed')->count(),
            'overdue' => (clone $query)->where('deadline_at', '<', now())->whereNotIn('status', $openStatuses)->count(),
            'due_today' => (clone $query)->whereBetween('deadline_at', [TimezoneDateTime::startOfDay(), TimezoneDateTime::endOfDay()])->whereNotIn('status', $openStatuses)->count(),
            'due_this_week' => (clone $query)
                ->whereBetween('deadline_at', [TimezoneDateTime::startOfDay(), now(business_timezone())->endOfWeek()->utc()])
                ->whereNotIn('status', $openStatuses)
                ->count(),
            'status_breakdown' => $this->countByField((clone $query), 'status'),
            'assignee_workload' => $this->assigneeWorkload((clone $query)),
            'urgent_tasks' => (clone $query)
                ->with(['assignedStaff:id,name,email,photo'])
                ->whereNotIn('status', $openStatuses)
                ->whereNotNull('deadline_at')
                ->orderByRaw('CASE WHEN deadline_at < ? THEN 0 WHEN deadline_at BETWEEN ? AND ? THEN 1 ELSE 2 END', [
                    now(),
                    TimezoneDateTime::startOfDay(),
                    TimezoneDateTime::endOfDay(),
                ])
                ->orderBy('deadline_at')
                ->limit(6)
                ->get()
                ->map(fn (TaskManagementTask $task): array => [
                    'id' => $task->id,
                    'title' => $task->title,
                    'status' => $task->status,
                    'deadline_at' => $task->deadline_at?->toISOString(),
                    'assigned_to' => $task->assigned_to,
                    'assigned_staff' => $task->assignedStaff ? [
                        'id' => $task->assignedStaff->id,
                        'name' => $task->assignedStaff->name,
                        'email' => $task->assignedStaff->email,
                        'avatar' => $task->assignedStaff->photo_url,
                    ] : null,
                ])
                ->all(),
            'recent_activity' => $recentActivity
                ->map(fn (TaskManagementActivityLog $item): array => [
                    'id' => $item->id,
                    'label' => $item->label,
                    'event' => $item->event,
                    'created_at' => $item->created_at?->toISOString(),
                    'task' => $item->task ? [
                        'id' => $item->task->id,
                        'title' => $item->task->title,
                        'status' => $item->task->status,
                        'deadline_at' => $item->task->deadline_at?->toISOString(),
                    ] : null,
                    'user' => $item->user ? [
                        'id' => $item->user->id,
                        'name' => $item->user->name,
                        'email' => $item->user->email,
                        'avatar' => $item->user->photo_url,
                    ] : null,
                ])
                ->all(),
            'recent_activity_meta' => [
                'window_days' => 7,
                'limit' => $recentActivityUsesFallback ? 5 : 10,
                'fallback' => $recentActivityUsesFallback,
            ],
        ];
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

    private function assigneeWorkload(Builder $query): array
    {
        $items = $query
            ->selectRaw('COALESCE(assigned_to, 0) as assigned_to, COUNT(*) as total')
            ->groupBy(DB::raw('COALESCE(assigned_to, 0)'))
            ->orderByDesc('total')
            ->limit(8)
            ->get();
        $staffNames = User::query()
            ->whereIn('id', $items->pluck('assigned_to')->filter()->all())
            ->pluck('name', 'id');

        return $items
            ->map(fn ($row): array => [
                'name' => $row->assigned_to ? (string) ($staffNames[$row->assigned_to] ?? "Staff #{$row->assigned_to}") : 'Unassigned',
                'total' => (int) $row->total,
            ])
            ->all();
    }
}
