<?php

namespace Modules\TaskManagement\Services;

use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Modules\TaskManagement\Models\TaskManagementTask;

class TaskManagementTaskQueryService
{
    public function visibleQuery(?User $user): Builder
    {
        $query = TaskManagementTask::query();

        if ($this->canManageAll($user)) {
            return $query;
        }

        if (! $user) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where(function (Builder $query) use ($user): void {
            $query->where('assigned_to', $user->id)
                ->orWhere('created_by', $user->id)
                ->orWhere('updated_by', $user->id)
                ->orWhereHas('assignees', fn (Builder $query) => $query->where('user_id', $user->id))
                ->orWhereHas('watchers', fn (Builder $query) => $query->where('user_id', $user->id))
                ->orWhereHas('subtasks.assignees', fn (Builder $query) => $query->where('user_id', $user->id));
        });
    }

    public function staffAssignedQuery(User $staff, ?User $viewer = null): Builder
    {
        return $this->visibleQuery($viewer)
            ->whereNull('parent_id')
            ->where(function (Builder $query) use ($staff): void {
                $query->where('assigned_to', $staff->id)
                    ->orWhereHas('assignees', fn (Builder $assigneeQuery) => $assigneeQuery->where('user_id', $staff->id));
            });
    }

    public function taskListQuery(array $filters, ?User $user, bool $includeQuickScope = true): Builder
    {
        return $this->visibleQuery($user)
            ->whereNull('parent_id')
            ->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', '%'.$search.'%')
                        ->orWhere('description', 'like', '%'.$search.'%');
                });
            })
            ->when($includeQuickScope && filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['priority'] ?? null), fn (Builder $query) => $query->where('priority', $filters['priority']))
            ->when(filled($filters['tag_id'] ?? null), fn (Builder $query) => $query->whereHas('tags', fn (Builder $query) => $query->whereKey($filters['tag_id'])))
            ->when(filled($filters['assigned_to'] ?? null), fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('assigned_to', $filters['assigned_to'])
                ->orWhereHas('assignees', fn (Builder $query) => $query->where('user_id', $filters['assigned_to']))))
            ->when($includeQuickScope && filled($filters['date'] ?? null), fn (Builder $query) => $query->whereBetween('deadline_at', [TimezoneDateTime::startOfDay($filters['date']), TimezoneDateTime::endOfDay($filters['date'])]))
            ->when($includeQuickScope && filled($filters['work_queue'] ?? null), fn (Builder $query) => $this->applyWorkQueue($query, (string) $filters['work_queue'], $user));
    }

    public function applyWorkQueue(Builder $query, string $queue, ?User $user): Builder
    {
        $today = now(business_timezone())->toDateString();

        return match ($queue) {
            'assigned_to_me' => $user
                ? $query->where(fn (Builder $query) => $query
                    ->where('assigned_to', $user->id)
                    ->orWhereHas('assignees', fn (Builder $query) => $query->where('user_id', $user->id))
                    ->orWhereHas('subtasks.assignees', fn (Builder $query) => $query->where('user_id', $user->id)))
                : $query->whereRaw('1 = 0'),
            'assigned_by_me' => $user ? $query->where('created_by', $user->id) : $query->whereRaw('1 = 0'),
            'due_today' => $query->whereBetween('deadline_at', [TimezoneDateTime::startOfDay($today), TimezoneDateTime::endOfDay($today)])->whereNotIn('status', ['completed', 'cancelled']),
            'upcoming' => $query->where('deadline_at', '>', TimezoneDateTime::endOfDay($today))->whereNotIn('status', ['completed', 'cancelled']),
            'overdue' => $query->where('deadline_at', '<', now())->whereNotIn('status', ['completed', 'cancelled']),
            'watching' => $user
                ? $query->whereHas('watchers', fn (Builder $query) => $query->where('user_id', $user->id))
                : $query->whereRaw('1 = 0'),
            'completed_recently' => $query->where('status', 'completed')->where('completed_at', '>=', now()->subDays(14)),
            'waiting_for_others' => $user
                ? $query->where('created_by', $user->id)->where('assigned_to', '!=', $user->id)->whereNotIn('status', ['completed', 'cancelled'])
                : $query->whereRaw('1 = 0'),
            default => $query,
        };
    }

    public function canAccess(TaskManagementTask $task, ?User $user): bool
    {
        if ($this->canManageAll($user)) {
            return true;
        }

        if (! $user) {
            return false;
        }

        $staffIds = collect([
            $task->assigned_to,
            $task->created_by,
            $task->updated_by,
        ])
            ->merge($task->assignees()->pluck('user_id')->all())
            ->merge($task->watchers()->pluck('user_id')->all())
            ->merge($task->subtasks()->pluck('assigned_to')->all())
            ->map(fn (mixed $value): int => (int) $value)
            ->filter()
            ->unique();

        return $staffIds->contains((int) $user->id);
    }

    public function canManageAll(?User $user): bool
    {
        return (bool) ($user?->isSuperAdmin() || $user?->hasPermission('task-management-tasks-manage'));
    }
}
