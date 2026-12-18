<?php

namespace Modules\TaskManagement\Services;

use App\Models\SettingOption;
use App\Models\User;
use App\Services\SettingOptionService;
use App\Support\TimezoneDateTime;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\TaskManagement\Models\TaskManagementActivityLog;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Models\TaskManagementTaskAssignee;
use Modules\TaskManagement\Models\TaskManagementTaskWatcher;

class TaskManagementTaskService
{
    public function __construct(
        private readonly TaskManagementNotificationService $notifications,
        private readonly TaskManagementTaskQueryService $queries,
    ) {}

    public function list(array $filters = [], ?User $user = null): LengthAwarePaginator
    {
        $perPage = max(5, min((int) ($filters['per_page'] ?? 15), 100));
        $query = $this->queries->taskListQuery($filters, $user)
            ->with($this->taskSummaryRelations());

        if (($filters['view_mode'] ?? 'list') === 'kanban') {
            $query
                ->orderBy('status')
                ->orderBy('sort_order')
                ->latest('deadline_at')
                ->latest('id');
        } else {
            $query->latest('id');
        }

        return $query
            ->paginate($perPage)
            ->withQueryString();
    }

    public function staffProfileSnapshot(User $staff, ?User $viewer = null, int $limit = 8): array
    {
        $query = $this->queries->staffAssignedQuery($staff, $viewer);
        $openStatuses = ['completed', 'cancelled'];

        $tasks = (clone $query)
            ->with(['assignedStaff:id,name,email,photo', 'tags:id,name'])
            ->orderByRaw('CASE WHEN deadline_at IS NULL THEN 1 ELSE 0 END')
            ->orderBy('deadline_at')
            ->orderBy('sort_order')
            ->latest('id')
            ->limit($limit)
            ->get();

        return [
            'summary' => [
                'total' => (clone $query)->count(),
                'open' => (clone $query)->whereNotIn('status', $openStatuses)->count(),
                'completed' => (clone $query)->where('status', 'completed')->count(),
                'overdue' => (clone $query)->where('deadline_at', '<', now())->whereNotIn('status', $openStatuses)->count(),
                'due_today' => (clone $query)->whereBetween('deadline_at', [TimezoneDateTime::startOfDay(), TimezoneDateTime::endOfDay()])->whereNotIn('status', $openStatuses)->count(),
            ],
            'assigned_tasks' => $tasks->map(fn (TaskManagementTask $task): array => [
                'id' => $task->id,
                'title' => $task->title,
                'status' => $task->status,
                'priority' => $task->priority,
                'deadline_at' => $task->deadline_at?->toISOString(),
                'updated_at' => $task->updated_at?->toISOString(),
                'related_type' => $task->related_type,
                'assigned_staff' => $task->assignedStaff ? [
                    'id' => $task->assignedStaff->id,
                    'name' => $task->assignedStaff->name,
                    'email' => $task->assignedStaff->email,
                    'avatar' => $task->assignedStaff->photo_url,
                ] : null,
                'tags' => $task->tags->map(fn (SettingOption $tag): array => [
                    'id' => $tag->id,
                    'name' => $tag->name,
                ])->values()->all(),
            ])->values()->all(),
        ];
    }

    public function staffProfileActivity(User $staff, ?User $viewer = null, int $limit = 10): array
    {
        $visibleTaskIds = $this->queries->staffAssignedQuery($staff, $viewer)->select('id');

        return TaskManagementActivityLog::query()
            ->with([
                'task:id,title,status,deadline_at',
                'user:id,name,email,photo',
            ])
            ->where(function (Builder $query) use ($staff, $visibleTaskIds): void {
                $query->where('user_id', $staff->id)
                    ->orWhereIn('task_id', $visibleTaskIds);
            })
            ->latest('id')
            ->limit($limit)
            ->get()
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
            ->values()
            ->all();
    }

    public function create(array $data, ?User $user = null): TaskManagementTask
    {
        $attachments = $data['attachments'] ?? [];
        $assigneeIds = $this->incomingAssigneeIds($data);
        $checklist = $this->incomingChecklist($data);
        $tags = $this->incomingTags($data);
        if (Arr::has($data, 'assignee_ids') && ! Arr::has($data, 'assigned_to')) {
            $data['assigned_to'] = $assigneeIds[0] ?? null;
        }
        unset($data['attachments']);

        $data = $this->normalizeData($data);
        $data['sort_order'] = $data['sort_order'] ?? $this->nextTaskSortOrder($data['status'], $data['parent_id'] ?? null);
        $data['created_by'] = $user?->id;
        $data['updated_by'] = $user?->id;

        $task = DB::transaction(function () use ($data, $attachments, $assigneeIds, $checklist, $tags, $user): TaskManagementTask {
            $task = TaskManagementTask::query()->create($data);

            $this->syncAssignees($task, $assigneeIds, $user);
            $this->syncChecklist($task, $checklist, $user);
            $this->syncTags($task, $tags, $user);
            $this->syncAttachments($task, $attachments, $user);
            $this->recordActivity($task, 'task_created', 'Task created', $user?->id);

            return $task;
        });

        $this->notifications->taskCreatedAssigned(
            $task->refresh(),
            collect($assigneeIds)
                ->all(),
            $user
        );

        return $task->load($this->taskRelations());
    }

    public function find(int $id, ?User $user = null): TaskManagementTask
    {
        $task = TaskManagementTask::query()
            ->with($this->taskRelations())
            ->findOrFail($id);

        $this->authorizeAccess($task, $user);

        return $task;
    }

    public function update(TaskManagementTask $task, array $data, ?User $user = null): TaskManagementTask
    {
        $this->authorizeAccess($task, $user);

        $syncingAttachments = Arr::has($data, 'attachments');
        $attachments = $data['attachments'] ?? [];
        $syncingAssignees = Arr::has($data, 'assignee_ids')
            || Arr::has($data, 'assigned_to');
        $assigneeIds = $this->incomingAssigneeIds($data, $task);
        $syncingChecklist = Arr::has($data, 'checklist');
        $checklist = $this->incomingChecklist($data);
        $syncingTags = Arr::has($data, 'tag_ids') || Arr::has($data, 'tags');
        $tags = $this->incomingTags($data);
        if (Arr::has($data, 'assignee_ids') && ! Arr::has($data, 'assigned_to')) {
            $data['assigned_to'] = $assigneeIds[0] ?? null;
        }
        unset($data['attachments']);

        $previousAssigneeIds = $syncingAssignees ? $this->taskAssigneeIds($task)->all() : [];
        $data = $this->normalizeData($data, $task);
        $activityChanges = $this->activityChanges($task, $data);
        $data['updated_by'] = $user?->id;

        DB::transaction(function () use ($task, $data, $syncingAttachments, $attachments, $syncingAssignees, $assigneeIds, $syncingChecklist, $checklist, $syncingTags, $tags, $user): void {
            $task->update($data);

            if ($syncingAssignees) {
                $this->syncAssignees($task, $assigneeIds, $user);
            }

            if ($syncingChecklist) {
                $activity = $this->syncChecklist($task, $checklist, $user);

                if ($activity) {
                    $this->recordActivity($task, $activity['event'], $activity['label'], $user?->id, $activity['properties']);
                }
            }

            if ($syncingTags) {
                $activity = $this->syncTags($task, $tags, $user);

                if ($activity) {
                    $this->recordActivity($task, $activity['event'], $activity['label'], $user?->id, $activity['properties']);
                }
            }

            if ($syncingAttachments) {
                $activity = $this->syncAttachments($task, $attachments, $user);

                if ($activity) {
                    $this->recordActivity($task, $activity['event'], $activity['label'], $user?->id, $activity['properties']);
                }
            }
        });

        foreach ($activityChanges as $change) {
            $this->recordActivity($task, $change['event'], $change['label'], $user?->id, $change['properties']);
        }

        if ($syncingAssignees) {
            $addedAssigneeIds = array_values(array_diff($assigneeIds, $previousAssigneeIds));

            $this->notifications->taskAssigned(
                $task->refresh(),
                collect($addedAssigneeIds)
                    ->all(),
                $user
            );
        }

        return $task->refresh()->load($this->taskRelations());
    }

    public function delete(TaskManagementTask $task, ?User $user = null): void
    {
        $this->authorizeAccess($task, $user);
        $this->recordActivity($task, 'task_deleted', 'Task deleted', $user?->id);
        $task->delete();
    }

    public function reorder(array $items, ?User $user = null): Collection
    {
        $items = collect($items)
            ->map(fn (array $item): array => [
                'id' => (int) $item['id'],
                'status' => (string) $item['status'],
                'sort_order' => (int) $item['sort_order'],
            ])
            ->values();
        $ids = $items->pluck('id')->all();
        $tasks = $this->queries->visibleQuery($user)
            ->whereNull('parent_id')
            ->whereIn('id', $ids)
            ->get()
            ->keyBy('id');

        if ($tasks->count() !== count($ids)) {
            throw ValidationException::withMessages([
                'tasks' => 'One or more tasks are not available for reordering.',
            ]);
        }

        DB::transaction(function () use ($items, $tasks, $user): void {
            foreach ($items as $item) {
                $task = $tasks->get($item['id']);
                $previousStatus = (string) $task->status;

                $task->update([
                    'status' => $item['status'],
                    'sort_order' => $item['sort_order'],
                    'updated_by' => $user?->id,
                ]);

                if ($previousStatus !== $item['status']) {
                    $this->recordActivity($task, 'status_changed', 'Status changed', $user?->id, [
                        'old_status' => $previousStatus,
                        'new_status' => $item['status'],
                    ]);
                }
            }
        });

        return TaskManagementTask::query()
            ->with($this->taskSummaryRelations())
            ->whereIn('id', $ids)
            ->orderBy('status')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }

    public function createSubtask(TaskManagementTask $parentTask, array $data, ?User $user = null): TaskManagementTask
    {
        $this->authorizeAccess($parentTask, $user);
        $this->ensureParentTask($parentTask);
        $data = TimezoneDateTime::normalizeFields($data, ['deadline_at']);

        $subtask = DB::transaction(function () use ($parentTask, $data, $user): TaskManagementTask {
            $subtask = TaskManagementTask::query()->create([
                'parent_id' => $parentTask->id,
                'title' => $data['title'],
                'description' => $data['description'] ?? null,
                'priority' => $parentTask->priority,
                'status' => $data['status'] ?? 'todo',
                'deadline_at' => $data['deadline_at'] ?? null,
                'assigned_to' => $data['assigned_to'] ?? null,
                'created_by' => $user?->id,
                'updated_by' => $user?->id,
                'metadata' => [],
            ]);

            $this->syncAssignees($subtask, [$data['assigned_to'] ?? null], $user);
            $this->recordActivity($parentTask, 'subtask_created', 'Subtask created: '.$subtask->title, $user?->id, [
                'subtask_id' => $subtask->id,
                'subtask_title' => $subtask->title,
            ]);

            return $subtask;
        });

        $assignedTo = (int) ($subtask->assigned_to ?? 0);

        if ($assignedTo > 0 && (! $user || $assignedTo !== (int) $user->id)) {
            $this->notifications->subtaskAssigned(
                $parentTask,
                $subtask,
                [$assignedTo],
                $user
            );
        }

        return $parentTask->refresh()->load($this->taskRelations());
    }

    public function updateSubtask(TaskManagementTask $parentTask, TaskManagementTask $subtask, array $data, ?User $user = null): TaskManagementTask
    {
        $this->authorizeSubtask($parentTask, $subtask, $user);

        $canFullyManage = $this->canFullyManageSubtasks($user);
        $payload = $canFullyManage
            ? Arr::only($data, ['title', 'description', 'status', 'deadline_at', 'assigned_to'])
            : Arr::only($data, ['description', 'status']);
        $payload = TimezoneDateTime::normalizeFields($payload, ['deadline_at']);

        if ($payload === []) {
            throw ValidationException::withMessages([
                'subtask' => 'No allowed subtask fields were provided.',
            ]);
        }

        $previousAssignedTo = (int) ($subtask->assigned_to ?? 0);
        $previousStatus = (string) ($subtask->status ?? '');

        DB::transaction(function () use ($parentTask, $subtask, $payload, $canFullyManage, $user): void {
            $activity = $this->subtaskActivity($subtask, $payload, ! $canFullyManage);
            $payload['updated_by'] = $user?->id;

            if (array_key_exists('assigned_to', $payload)) {
                $this->syncAssignees($subtask, [$payload['assigned_to']], $user);
            }

            $subtask->update($payload);

            $this->recordActivity($parentTask, $activity['event'], $activity['label'], $user?->id, $activity['properties']);
        });

        $subtask->refresh();
        $assignedTo = (int) ($subtask->assigned_to ?? 0);

        if (array_key_exists('assigned_to', $payload) && $assignedTo > 0 && $assignedTo !== $previousAssignedTo && (! $user || $assignedTo !== (int) $user->id)) {
            $this->notifications->subtaskAssigned(
                $parentTask,
                $subtask,
                [$assignedTo],
                $user
            );
        }

        if (array_key_exists('status', $payload) && $assignedTo > 0 && (string) $subtask->status !== $previousStatus && (! $user || $assignedTo !== (int) $user->id)) {
            $this->notifications->subtaskStatusChanged(
                $parentTask,
                $subtask,
                [$assignedTo],
                $user
            );
        }

        return $parentTask->refresh()->load($this->taskRelations());
    }

    public function deleteSubtask(TaskManagementTask $parentTask, TaskManagementTask $subtask, ?User $user = null): TaskManagementTask
    {
        $this->authorizeSubtask($parentTask, $subtask, $user, requireFullAccess: true);

        DB::transaction(function () use ($parentTask, $subtask, $user): void {
            $subtaskId = $subtask->id;
            $subtaskTitle = $subtask->title;
            $subtask->delete();

            $this->recordActivity($parentTask, 'subtask_deleted', 'Subtask deleted: '.$subtaskTitle, $user?->id, [
                'subtask_id' => $subtaskId,
                'subtask_title' => $subtaskTitle,
            ]);
        });

        return $parentTask->refresh()->load($this->taskRelations());
    }

    public function assign(TaskManagementTask $task, array $assigneeIds, ?User $user = null): TaskManagementTask
    {
        $this->authorizeAccess($task, $user);

        $assigneeIds = collect($assigneeIds)
            ->map(fn (mixed $id): int => (int) $id)
            ->filter()
            ->unique()
            ->values();
        $previousAssigneeIds = $this->taskAssigneeIds($task)->all();
        $primaryAssignee = $assigneeIds->first();

        DB::transaction(function () use ($task, $assigneeIds, $primaryAssignee, $user): void {
            $task->update([
                'assigned_to' => $primaryAssignee,
                'updated_by' => $user?->id,
                'metadata' => $this->metadataWithoutManagedKeys($task->metadata),
            ]);
            $this->syncAssignees($task, $assigneeIds, $user);
        });

        $this->recordActivity($task, 'assignees_updated', 'Assignees updated', $user?->id, [
            'assignee_ids' => $assigneeIds->all(),
        ]);

        $addedAssigneeIds = array_values(array_diff($assigneeIds->all(), $previousAssigneeIds));

        $this->notifications->taskAssigned(
            $task->refresh(),
            collect($addedAssigneeIds)
                ->all(),
            $user
        );

        return $task->load($this->taskRelations());
    }

    public function watch(TaskManagementTask $task, ?User $user = null): TaskManagementTask
    {
        $this->authorizeAccess($task, $user);

        if (! $user) {
            throw new AuthorizationException;
        }

        if ($this->taskAssigneeIds($task)->contains((int) $user->id)) {
            return $task->load($this->taskRelations());
        }

        return $this->setWatching($task, $user, true);
    }

    public function unwatch(TaskManagementTask $task, ?User $user = null): TaskManagementTask
    {
        $this->authorizeAccess($task, $user);

        if (! $user) {
            throw new AuthorizationException;
        }

        return $this->setWatching($task, $user, false);
    }

    public function syncWatchers(TaskManagementTask $task, array $watchers, ?User $user = null): TaskManagementTask
    {
        $this->authorizeAccess($task, $user);
        $this->authorizeWatcherManagement($user);
        $this->ensureParentTask($task);

        $taskAssigneeIds = $this->taskAssigneeIds($task);
        $watchers = collect($watchers)
            ->map(fn (mixed $watcher): array => $this->normalizeWatcherPayload($watcher))
            ->filter(fn (array $watcher): bool => (int) ($watcher['user_id'] ?? 0) > 0)
            ->reject(fn (array $watcher): bool => $taskAssigneeIds->contains((int) $watcher['user_id']))
            ->unique('user_id')
            ->values();
        $existingWatcherIds = $task->watchers()
            ->pluck('user_id')
            ->map(fn (int|string $id): int => (int) $id)
            ->all();
        $watcherIds = $watchers->pluck('user_id')->map(fn (mixed $id): int => (int) $id)->all();

        DB::transaction(function () use ($task, $watchers, $watcherIds, $user): void {
            if ($watcherIds === []) {
                $task->watchers()->delete();
            } else {
                $task->watchers()
                    ->whereNotIn('user_id', $watcherIds)
                    ->delete();
            }

            foreach ($watchers as $watcher) {
                $muted = ($watcher['notify_level'] ?? TaskManagementTaskWatcher::NOTIFY_IMPORTANT) === TaskManagementTaskWatcher::NOTIFY_MUTED;

                $existingWatcher = $task->watchers()->where('user_id', $watcher['user_id'])->first();

                $task->watchers()->updateOrCreate([
                    'user_id' => $watcher['user_id'],
                ], [
                    'added_by' => $existingWatcher?->added_by ?? $user?->id,
                    'watched_at' => $watcher['watched_at'] ?? $existingWatcher?->watched_at ?? now(),
                    'seen_at' => $watcher['seen_at'] ?? null,
                    'last_seen_at' => $watcher['last_seen_at'] ?? null,
                    'muted_at' => $muted ? now() : null,
                    'notify_level' => $watcher['notify_level'] ?? TaskManagementTaskWatcher::NOTIFY_IMPORTANT,
                ]);
            }

            $task->update([
                'metadata' => $this->metadataWithoutManagedKeys($task->metadata),
                'updated_by' => $user?->id,
            ]);
        });

        $this->recordActivity($task, 'watchers_updated', 'Watchers updated', $user?->id, [
            'watcher_ids' => $watcherIds,
        ]);

        $addedWatcherIds = array_values(array_diff($watcherIds, $existingWatcherIds));
        $this->notifications->watcherAdded(
            $task->refresh(),
            collect($addedWatcherIds)
                ->all(),
            $user
        );

        return $task->refresh()->load($this->taskRelations());
    }

    public function complete(TaskManagementTask $task, ?User $user = null): TaskManagementTask
    {
        return $this->update($task, [
            'title' => $task->title,
            'status' => 'completed',
            'completed_at' => now(),
        ], $user);
    }

    public function reopen(TaskManagementTask $task, ?User $user = null): TaskManagementTask
    {
        return $this->update($task, [
            'title' => $task->title,
            'status' => 'todo',
            'completed_at' => null,
        ], $user);
    }

    public function archive(TaskManagementTask $task, ?User $user = null): TaskManagementTask
    {
        return $this->update($task, [
            'title' => $task->title,
            'metadata' => [
                ...((array) $task->metadata),
                'archived_at' => now()->toISOString(),
            ],
        ], $user);
    }

    public function bulkAction(array $payload, ?User $user = null): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $tasks = $this->queries->visibleQuery($user)
            ->whereNull('parent_id')
            ->whereKey($ids)
            ->get();
        $processed = 0;

        foreach ($tasks as $task) {
            match ($payload['action']) {
                'change_status' => $this->update($task, [
                    'title' => $task->title,
                    'status' => $payload['values']['status'],
                ], $user),
                'assign' => $this->assign($task, [$payload['values']['assigned_to']], $user),
                'delete' => $this->delete($task, $user),
            };

            $processed++;
        }

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function authorizeAccess(TaskManagementTask $task, ?User $user): void
    {
        if ($this->queries->canAccess($task, $user)) {
            return;
        }

        throw new AuthorizationException;
    }

    public function recordActivity(TaskManagementTask $task, string $event, string $label, ?int $userId = null, array $properties = []): void
    {
        $task->activityLogs()->create([
            'user_id' => $userId,
            'event' => $event,
            'label' => $label,
            'properties' => $properties,
        ]);
    }

    private function nextTaskSortOrder(string $status, ?int $parentId = null): int
    {
        return ((int) TaskManagementTask::query()
            ->where('status', $status)
            ->where('parent_id', $parentId)
            ->max('sort_order')) + 1;
    }

    private function authorizeWatcherManagement(?User $user): void
    {
        if ($user?->isSuperAdmin()
            || $user?->hasPermission('task-management-tasks-watchers')) {
            return;
        }

        throw new AuthorizationException;
    }

    private function normalizeWatcherPayload(mixed $watcher): array
    {
        if (is_numeric($watcher)) {
            return [
                'user_id' => (int) $watcher,
                'notify_level' => TaskManagementTaskWatcher::NOTIFY_IMPORTANT,
            ];
        }

        $watcher = is_array($watcher) ? $watcher : [];
        $notifyLevel = (string) ($watcher['notify_level'] ?? TaskManagementTaskWatcher::NOTIFY_IMPORTANT);
        $allowedLevels = [
            TaskManagementTaskWatcher::NOTIFY_IMPORTANT,
            TaskManagementTaskWatcher::NOTIFY_ALL,
            TaskManagementTaskWatcher::NOTIFY_MENTIONS,
            TaskManagementTaskWatcher::NOTIFY_MUTED,
        ];

        return [
            'user_id' => (int) ($watcher['user_id'] ?? $watcher['id'] ?? 0),
            'notify_level' => in_array($notifyLevel, $allowedLevels, true)
                ? $notifyLevel
                : TaskManagementTaskWatcher::NOTIFY_IMPORTANT,
            'watched_at' => $watcher['watched_at'] ?? null,
            'seen_at' => $watcher['seen_at'] ?? null,
            'last_seen_at' => $watcher['last_seen_at'] ?? null,
        ];
    }

    private function normalizeData(array $data, ?TaskManagementTask $task = null): array
    {
        $data = TimezoneDateTime::normalizeFields($data, ['start_at', 'deadline_at', 'completed_at', 'remind_at']);
        unset($data['related_entity']);
        unset($data['assignee_ids'], $data['checklist'], $data['tag_ids'], $data['tags']);

        $data['metadata'] = $this->metadataWithoutManagedKeys($data['metadata'] ?? $task?->metadata);

        $priority = $data['priority'] ?? $task?->priority ?? $this->defaultTaskPriority();

        if ($priority !== null) {
            $data['priority'] = $priority;
        } else {
            unset($data['priority']);
        }

        $data['status'] = $data['status'] ?? $task?->status ?? 'todo';

        if (($data['status'] ?? null) === 'completed' && empty($data['completed_at'])) {
            $data['completed_at'] = $task?->completed_at ?? now();
        }

        return $data;
    }

    private function taskSummaryRelations(): array
    {
        return [
            'assignedStaff:id,name,email,photo',
            'assignees.user:id,name,email,photo',
            'watchers.user:id,name,email,photo',
            'watchers.addedBy:id,name,email,photo',
            'checklists',
            'tags',
            'subtasks.assignedStaff:id,name,email,photo',
            'subtasks.assignees.user:id,name,email,photo',
            'attachments.media',
            'attachments.uploadedBy:id,name,email,photo',
            'reminders.user:id,name,email,photo',
        ];
    }

    private function defaultTaskPriority(): ?string
    {
        return app(SettingOptionService::class)
            ->group('task_management', 'priorities', activeOnly: true)
            ->sortByDesc('is_default')
            ->pluck('key')
            ->first();
    }

    private function taskRelations(): array
    {
        return [
            ...$this->taskSummaryRelations(),
            'activityLogs.user:id,name,email,photo',
        ];
    }

    private function syncAttachments(TaskManagementTask $task, array $attachments, ?User $user = null): ?array
    {
        $mediaIds = collect($attachments)
            ->pluck('media_id')
            ->filter()
            ->map(fn (int|string $mediaId): int => (int) $mediaId)
            ->unique()
            ->values();

        $existingMediaIds = $task->attachments()
            ->pluck('media_id')
            ->map(fn (int|string $mediaId): int => (int) $mediaId)
            ->values();

        $existingIds = $existingMediaIds->all();
        $nextIds = $mediaIds->all();
        $changed = $existingIds !== $nextIds;
        $addedCount = count(array_diff($nextIds, $existingIds));
        $removedCount = count(array_diff($existingIds, $nextIds));

        $task->attachments()->delete();

        if ($mediaIds->isNotEmpty()) {
            $task->attachments()->insert($mediaIds->map(fn (int $mediaId, int $index): array => [
                'task_id' => $task->id,
                'media_id' => $mediaId,
                'uploaded_by' => $user?->id,
                'sort_order' => $index,
                'created_at' => now(),
                'updated_at' => now(),
            ])->all());
        }

        if (! $changed) {
            return null;
        }

        if ($addedCount > 0 && $removedCount === 0) {
            return [
                'event' => 'attachment_added',
                'label' => $addedCount === 1 ? 'Attachment added' : "{$addedCount} attachments added",
                'properties' => ['added_count' => $addedCount, 'removed_count' => 0],
            ];
        }

        if ($removedCount > 0 && $addedCount === 0) {
            return [
                'event' => 'attachment_removed',
                'label' => $removedCount === 1 ? 'Attachment removed' : "{$removedCount} attachments removed",
                'properties' => ['added_count' => 0, 'removed_count' => $removedCount],
            ];
        }

        return [
            'event' => 'attachments_updated',
            'label' => 'Attachments updated',
            'properties' => ['added_count' => $addedCount, 'removed_count' => $removedCount],
        ];
    }

    private function activityChanges(TaskManagementTask $task, array $data): array
    {
        $changes = [
            'title' => ['title_updated', 'Title updated'],
            'description' => ['description_updated', 'Description updated'],
            'status' => ['status_changed', 'Status changed'],
            'priority' => ['priority_changed', 'Priority changed'],
            'assigned_to' => ['assignee_changed', 'Primary assignee changed'],
            'deadline_at' => ['due_date_changed', 'Due date changed'],
            'remind_at' => ['reminder_changed', 'Reminder changed'],
            'completed_at' => ['completion_changed', 'Completion changed'],
        ];

        return collect($changes)
            ->filter(fn (array $change, string $field): bool => Arr::has($data, $field) && (string) $task->{$field} !== (string) $data[$field])
            ->map(fn (array $change, string $field): array => [
                'event' => $change[0],
                'label' => $change[1],
                'properties' => [
                    'field' => $field,
                    'old' => $task->{$field},
                    'new' => $data[$field],
                ],
            ])
            ->values()
            ->all();
    }

    private function setWatching(TaskManagementTask $task, User $user, bool $watching): TaskManagementTask
    {
        DB::transaction(function () use ($task, $user, $watching): void {
            if ($watching) {
                $task->watchers()->updateOrCreate([
                    'user_id' => $user->id,
                ], [
                    'added_by' => $user->id,
                    'watched_at' => now(),
                    'last_seen_at' => now(),
                    'notify_level' => TaskManagementTaskWatcher::NOTIFY_IMPORTANT,
                    'muted_at' => null,
                ]);
            } else {
                $task->watchers()
                    ->where('user_id', $user->id)
                    ->delete();
            }

            $task->update([
                'metadata' => $this->metadataWithoutManagedKeys($task->metadata),
                'updated_by' => $user->id,
            ]);
        });

        $this->recordActivity($task, $watching ? 'watcher_added' : 'watcher_removed', $watching ? 'Watcher added' : 'Watcher removed', $user->id);

        return $task->refresh()->load($this->taskRelations());
    }

    private function incomingAssigneeIds(array $data, ?TaskManagementTask $task = null): array
    {
        if (Arr::has($data, 'assignee_ids')) {
            return collect($data['assignee_ids'] ?? [])
                ->map(fn (mixed $id): int => (int) $id)
                ->filter()
                ->unique()
                ->values()
                ->all();
        }

        $primaryAssignee = Arr::has($data, 'assigned_to') ? $data['assigned_to'] : $task?->assigned_to;

        return collect([$primaryAssignee])
            ->merge($this->currentCollaboratorIds($task))
            ->map(fn (mixed $value): int => (int) $value)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function incomingChecklist(array $data): array
    {
        $items = Arr::has($data, 'checklist')
            ? ($data['checklist'] ?? [])
            : [];

        return collect((array) $items)
            ->map(function (mixed $item): array {
                $item = is_array($item) ? $item : [];

                return [
                    'id' => is_numeric($item['id'] ?? null) ? (int) $item['id'] : null,
                    'title' => trim((string) ($item['title'] ?? $item['label'] ?? '')),
                    'is_completed' => (bool) ($item['is_completed'] ?? $item['completed'] ?? false),
                ];
            })
            ->filter(fn (array $item): bool => $item['title'] !== '')
            ->values()
            ->all();
    }

    private function incomingTags(array $data): array
    {
        if (Arr::has($data, 'tag_ids')) {
            return collect($data['tag_ids'] ?? [])
                ->map(fn (mixed $id): array => ['id' => (int) $id])
                ->filter(fn (array $tag): bool => $tag['id'] > 0)
                ->unique('id')
                ->values()
                ->all();
        }

        if (! Arr::has($data, 'tags')) {
            return [];
        }

        return collect($data['tags'] ?? [])
            ->map(function (mixed $tag): array {
                if (is_numeric($tag)) {
                    return ['id' => (int) $tag];
                }

                if (is_string($tag)) {
                    return ['id' => null, 'name' => trim($tag), 'color' => null];
                }

                $tag = is_array($tag) ? $tag : [];

                return [
                    'id' => is_numeric($tag['id'] ?? null) ? (int) $tag['id'] : null,
                    'name' => trim((string) ($tag['name'] ?? '')),
                    'color' => trim((string) ($tag['color'] ?? '')),
                ];
            })
            ->filter(fn (array $tag): bool => ! empty($tag['id']) || ($tag['name'] ?? '') !== '')
            ->unique(fn (array $tag): string => $tag['id'] ? 'id:'.$tag['id'] : 'name:'.Str::lower($tag['name']))
            ->values()
            ->all();
    }

    private function syncAssignees(TaskManagementTask $task, array $assigneeIds, ?User $user = null): void
    {
        $assigneeIds = collect($assigneeIds)
            ->map(fn (mixed $id): int => (int) $id)
            ->filter()
            ->unique()
            ->values();
        $primaryId = (int) ($assigneeIds->first() ?: 0);
        $collaboratorIds = $assigneeIds->filter(fn (int $id): bool => $id !== $primaryId)->values();

        if ($assigneeIds->isNotEmpty()) {
            $task->watchers()
                ->whereIn('user_id', $assigneeIds->all())
                ->delete();
        }

        $task->assignees()
            ->whereIn('role', [
                TaskManagementTaskAssignee::ROLE_ASSIGNEE,
                TaskManagementTaskAssignee::ROLE_COLLABORATOR,
            ])
            ->delete();

        if ($primaryId > 0) {
            $task->assignees()->create([
                'user_id' => $primaryId,
                'role' => TaskManagementTaskAssignee::ROLE_ASSIGNEE,
                'assigned_by' => $user?->id,
            ]);
        }

        if ($collaboratorIds->isNotEmpty()) {
            $task->assignees()->insert($collaboratorIds->map(fn (int $id): array => [
                'task_id' => $task->id,
                'user_id' => $id,
                'role' => TaskManagementTaskAssignee::ROLE_COLLABORATOR,
                'assigned_by' => $user?->id,
                'created_at' => now(),
                'updated_at' => now(),
            ])->all());
        }
    }

    private function subtaskActivity(TaskManagementTask $subtask, array $payload, bool $limitedUpdate): array
    {
        $properties = [
            'subtask_id' => $subtask->id,
            'subtask_title' => $subtask->title,
            'limited_update' => $limitedUpdate,
        ];

        if (array_key_exists('status', $payload) && (string) $payload['status'] !== (string) $subtask->status) {
            return [
                'event' => 'subtask_status_changed',
                'label' => 'Subtask status changed to '.$this->statusLabel((string) $payload['status']),
                'properties' => [
                    ...$properties,
                    'old_status' => $subtask->status,
                    'new_status' => $payload['status'],
                ],
            ];
        }

        if (array_key_exists('assigned_to', $payload) && (int) ($payload['assigned_to'] ?? 0) !== (int) $subtask->assigned_to) {
            return [
                'event' => 'subtask_assignee_changed',
                'label' => 'Subtask assignee changed: '.$subtask->title,
                'properties' => [
                    ...$properties,
                    'old_assigned_to' => $subtask->assigned_to,
                    'new_assigned_to' => $payload['assigned_to'],
                ],
            ];
        }

        if (array_key_exists('deadline_at', $payload) && (string) ($payload['deadline_at'] ?? '') !== (string) ($subtask->deadline_at ?? '')) {
            return [
                'event' => 'subtask_due_date_changed',
                'label' => 'Subtask due date changed: '.$subtask->title,
                'properties' => $properties,
            ];
        }

        if (array_key_exists('description', $payload) && (string) ($payload['description'] ?? '') !== (string) ($subtask->description ?? '')) {
            return [
                'event' => 'subtask_note_updated',
                'label' => 'Subtask note updated: '.$subtask->title,
                'properties' => $properties,
            ];
        }

        return [
            'event' => 'subtask_updated',
            'label' => 'Subtask updated: '.$subtask->title,
            'properties' => $properties,
        ];
    }

    private function syncChecklist(TaskManagementTask $task, array $items, ?User $user = null): ?array
    {
        $existingItems = $task->checklists()
            ->get(['id', 'title', 'is_completed', 'sort_order'])
            ->keyBy('id');
        $existing = $existingItems
            ->map(fn ($item): array => [
                'id' => $item->id,
                'title' => $item->title,
                'is_completed' => (bool) $item->is_completed,
                'sort_order' => (int) $item->sort_order,
            ])
            ->values()
            ->all();

        $next = collect($items)->map(fn (array $item, int $index): array => [
            'id' => $item['id'] ?? null,
            'title' => $item['title'],
            'is_completed' => (bool) $item['is_completed'],
            'sort_order' => $index,
        ])->values();

        $activity = $existing !== $next->all()
            ? $this->checklistActivity($existingItems, $next->all())
            : null;
        $keptIds = $next->pluck('id')->filter()->values()->all();

        $task->checklists()
            ->when($keptIds !== [], fn (Builder $query) => $query->whereNotIn('id', $keptIds))
            ->delete();

        foreach ($next as $item) {
            $attributes = [
                'title' => $item['title'],
                'is_completed' => $item['is_completed'],
                'completed_at' => $item['is_completed'] ? now() : null,
                'completed_by' => $item['is_completed'] ? $user?->id : null,
                'updated_by' => $user?->id,
                'sort_order' => $item['sort_order'],
            ];

            if ($item['id']) {
                $task->checklists()->whereKey($item['id'])->update($attributes);

                continue;
            }

            $task->checklists()->create([
                ...$attributes,
                'created_by' => $user?->id,
            ]);
        }

        return $activity;
    }

    private function syncTags(TaskManagementTask $task, array $tags, ?User $user = null): ?array
    {
        $existingIds = $task->tags()
            ->pluck('setting_options.id')
            ->map(fn (int|string $id): int => (int) $id)
            ->values()
            ->all();
        $tagIds = collect($tags)
            ->map(fn (array $tag): ?int => $this->resolveTagId($tag, $user))
            ->filter()
            ->unique()
            ->values()
            ->all();

        $task->tags()->sync($tagIds);

        if ($existingIds === $tagIds) {
            return null;
        }

        return [
            'event' => 'tags_updated',
            'label' => 'Tags updated',
            'properties' => [
                'old_tag_ids' => $existingIds,
                'new_tag_ids' => $tagIds,
            ],
        ];
    }

    private function resolveTagId(array $tag, ?User $user = null): ?int
    {
        if (! empty($tag['id'])) {
            return (int) $tag['id'];
        }

        $name = trim((string) ($tag['name'] ?? ''));

        if ($name === '') {
            return null;
        }

        $slug = Str::slug($name, '_');

        if ($slug === '') {
            return null;
        }

        $record = SettingOption::withTrashed()->firstOrNew([
            'module' => 'task_management',
            'group' => 'tags',
            'key' => $slug,
        ]);
        $record->module = 'task_management';
        $record->group = 'tags';
        $record->key = $slug;
        $record->name = $record->exists ? $record->name : $name;
        $record->color = $tag['color'] ?: ($record->color ?: '#64748b');
        $record->is_active = true;
        $record->updated_by = $user?->id;

        if (! $record->exists) {
            $record->created_by = $user?->id;
        }

        if ($record->trashed()) {
            $record->restore();
        }

        $record->save();

        return (int) $record->id;
    }

    private function checklistActivity($existingItems, array $nextItems): ?array
    {
        $existingIds = $existingItems->keys()->map(fn ($id): int => (int) $id)->all();
        $nextIds = collect($nextItems)->pluck('id')->filter()->map(fn ($id): int => (int) $id)->all();
        $added = collect($nextItems)->first(fn (array $item): bool => empty($item['id']));

        if ($added) {
            return [
                'event' => 'checklist_item_added',
                'label' => 'Checklist item added: '.$added['title'],
                'properties' => ['checklist_title' => $added['title']],
            ];
        }

        $removedIds = array_values(array_diff($existingIds, $nextIds));

        if ($removedIds !== []) {
            $removed = $existingItems->get($removedIds[0]);

            return [
                'event' => 'checklist_item_removed',
                'label' => 'Checklist item removed: '.($removed?->title ?: 'Checklist item'),
                'properties' => ['checklist_id' => $removedIds[0], 'checklist_title' => $removed?->title],
            ];
        }

        foreach ($nextItems as $item) {
            if (! $item['id'] || ! $existingItems->has($item['id'])) {
                continue;
            }

            $existing = $existingItems->get($item['id']);

            if ((bool) $existing->is_completed !== (bool) $item['is_completed']) {
                return [
                    'event' => $item['is_completed'] ? 'checklist_item_completed' : 'checklist_item_reopened',
                    'label' => ($item['is_completed'] ? 'Checklist item completed: ' : 'Checklist item reopened: ').$item['title'],
                    'properties' => ['checklist_id' => $item['id'], 'checklist_title' => $item['title']],
                ];
            }

            if ((string) $existing->title !== (string) $item['title']) {
                return [
                    'event' => 'checklist_item_updated',
                    'label' => 'Checklist item updated: '.$item['title'],
                    'properties' => ['checklist_id' => $item['id'], 'checklist_title' => $item['title']],
                ];
            }
        }

        return [
            'event' => 'checklist_updated',
            'label' => 'Checklist updated',
            'properties' => [],
        ];
    }

    private function currentCollaboratorIds(?TaskManagementTask $task): array
    {
        if (! $task) {
            return [];
        }

        $relationIds = $task->assignees()
            ->where('role', TaskManagementTaskAssignee::ROLE_COLLABORATOR)
            ->pluck('user_id')
            ->all();

        if ($relationIds !== []) {
            return $relationIds;
        }

        return [];
    }

    private function taskAssigneeIds(TaskManagementTask $task): Collection
    {
        return collect([$task->assigned_to])
            ->merge($task->assignees()->pluck('user_id')->all())
            ->map(fn (mixed $id): int => (int) $id)
            ->filter()
            ->unique()
            ->values();
    }

    private function metadataWithoutManagedKeys(mixed $metadata): array
    {
        $metadata = is_array($metadata) ? $metadata : [];
        unset($metadata['collaborators'], $metadata['watchers'], $metadata['checklist']);

        return $metadata;
    }

    private function statusLabel(string $status): string
    {
        return ucwords(str_replace('_', ' ', $status));
    }

    private function ensureParentTask(TaskManagementTask $task): void
    {
        if ($task->parent_id) {
            throw ValidationException::withMessages([
                'parent_id' => 'Subtasks cannot have child subtasks.',
            ]);
        }
    }

    private function authorizeSubtask(TaskManagementTask $parentTask, TaskManagementTask $subtask, ?User $user, bool $requireFullAccess = false): void
    {
        $this->authorizeAccess($parentTask, $user);

        if ((int) $subtask->parent_id !== (int) $parentTask->id) {
            throw ValidationException::withMessages([
                'subtask' => 'The selected subtask does not belong to this task.',
            ]);
        }

        if ($this->canFullyManageSubtasks($user)) {
            return;
        }

        if ($requireFullAccess || ! $user || ! $this->isSubtaskAssignee($subtask, $user)) {
            throw new AuthorizationException;
        }
    }

    private function canFullyManageSubtasks(?User $user): bool
    {
        return (bool) ($user?->isSuperAdmin()
            || $user?->hasPermission('task-management-tasks-subtasks'));
    }

    private function isSubtaskAssignee(TaskManagementTask $subtask, User $user): bool
    {
        if ((int) $subtask->assigned_to === (int) $user->id) {
            return true;
        }

        return $subtask->assignees()
            ->where('user_id', $user->id)
            ->exists();
    }
}
