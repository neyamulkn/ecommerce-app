<?php

namespace Modules\TaskManagement\Services;

use App\Models\User;
use App\Services\NotificationService;
use Modules\TaskManagement\Models\TaskManagementComment;
use Modules\TaskManagement\Models\TaskManagementReminder;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Models\TaskManagementTaskAssignee;
use Modules\TaskManagement\Models\TaskManagementTaskWatcher;

class TaskManagementNotificationService
{
    public function __construct(private readonly NotificationService $notifications) {}

    public function taskCreatedAssigned(TaskManagementTask $task, array $recipientIds, ?User $actor): void
    {
        $this->taskAssigned(
            task: $task,
            recipientIds: $recipientIds,
            actor: $actor,
            type: 'task_management.task_created_assigned'
        );
    }

    public function taskAssigned(
        TaskManagementTask $task,
        array $recipientIds,
        ?User $actor,
        string $type = 'task_management.task_assigned'
    ): void {
        $this->sendTaskNotification(
            task: $task,
            recipientIds: $recipientIds,
            type: $type,
            title: 'Task assigned',
            message: 'You were assigned to task: '.($task->title ?: "#{$task->id}"),
            actor: $actor
        );
    }

    public function watcherAdded(TaskManagementTask $task, array $recipientIds, ?User $actor): void
    {
        $this->sendTaskNotification(
            task: $task,
            recipientIds: $recipientIds,
            type: 'task_management.task_watcher_added',
            title: 'Added as task watcher',
            message: 'You were added as a watcher: '.($task->title ?: "#{$task->id}"),
            actor: $actor,
            emailTemplate: $this->watcherEmailTemplate()
        );
    }

    public function subtaskAssigned(TaskManagementTask $parentTask, TaskManagementTask $subtask, array $recipientIds, ?User $actor): void
    {
        $this->sendTaskNotification(
            task: $parentTask,
            recipientIds: $recipientIds,
            type: 'task_management.subtask_assigned',
            title: 'Subtask assigned',
            message: 'You were assigned to subtask: '.($subtask->title ?: "#{$subtask->id}"),
            actor: $actor,
            extraData: $this->subtaskData($subtask)
        );
    }

    public function subtaskStatusChanged(TaskManagementTask $parentTask, TaskManagementTask $subtask, array $recipientIds, ?User $actor): void
    {
        $this->sendTaskNotification(
            task: $parentTask,
            recipientIds: $recipientIds,
            type: 'task_management.subtask_status_changed',
            title: 'Subtask status changed',
            message: 'Subtask status changed to '.$this->label((string) $subtask->status).': '.($subtask->title ?: "#{$subtask->id}"),
            actor: $actor,
            extraData: $this->subtaskData($subtask)
        );
    }

    public function commentCreated(TaskManagementTask $task, TaskManagementComment $comment, ?User $actor): void
    {
        $recipientIds = $this->commentRecipientIds($task, $comment, $actor);

        if ($recipientIds === []) {
            return;
        }

        $isReply = filled($comment->parent_id);
        $taskTitle = trim((string) $task->title);
        $title = $isReply ? 'New task reply' : 'New task comment';
        $message = $isReply
            ? 'replied on task: '.($taskTitle ?: "#{$task->id}")
            : 'commented on task: '.($taskTitle ?: "#{$task->id}");
        $taskRoute = $this->taskRoute($task, $comment);

        $this->notifications->send(
            type: $isReply ? 'task_management.task_comment_reply_created' : 'task_management.task_comment_created',
            title: $title,
            message: $message,
            recipientIds: $recipientIds,
            notifiable: $task,
            data: [
                'task_id' => $task->id,
                'comment_id' => $comment->id,
                'parent_id' => $comment->parent_id,
                'module' => 'task',
                'related_type' => 'task_comment',
                'related_id' => $comment->id,
                'action_url' => $this->adminUrl($taskRoute),
                'route' => $taskRoute,
                'email_subject' => $title,
                'email_template' => 'TaskManagement::emails.task-comment-notification',
                'email_template_data' => [
                    'task' => [
                        'id' => $task->id,
                        'title' => $taskTitle ?: "#{$task->id}",
                    ],
                    'comment' => [
                        'id' => $comment->id,
                        'body' => $comment->body,
                        'is_reply' => $isReply,
                        'parent_id' => $comment->parent_id,
                    ],
                    'actor' => $this->actorData($actor),
                ],
            ],
            createdBy: $actor?->id,
            panel: 'admin',
            channels: ['database', 'email']
        );
    }

    public function reminderTriggered(TaskManagementTask $task, TaskManagementReminder $reminder, array $recipientIds): void
    {
        $channels = $this->normalizeChannels($reminder->channel ?: 'database');
        $taskRoute = $this->taskRoute($task);

        $this->notifications->send(
            type: 'task_management.reminder_triggered',
            title: 'Task reminder',
            message: 'Reminder for task: '.($task->title ?: "#{$task->id}"),
            recipientIds: $recipientIds,
            notifiable: $task,
            data: [
                'task_id' => $task->id,
                'reminder_id' => $reminder->id,
                'module' => 'task',
                'related_type' => 'task',
                'related_id' => $task->id,
                'action_url' => $this->adminUrl($taskRoute),
                'route' => $taskRoute,
                'email_subject' => 'Task reminder',
                'email_template' => 'TaskManagement::emails.task-notification',
                'email_template_data' => [
                    'task' => $this->taskData($task),
                    'actor' => [],
                    'type' => 'task_management.reminder_triggered',
                    'reminder' => [
                        'id' => $reminder->id,
                        'remind_at' => $reminder->remind_at?->toISOString(),
                        'description' => $reminder->description,
                    ],
                ],
            ],
            panel: 'admin',
            channels: $channels
        );
    }

    private function sendTaskNotification(
        TaskManagementTask $task,
        array $recipientIds,
        string $type,
        string $title,
        string $message,
        ?User $actor,
        string $emailTemplate = 'TaskManagement::emails.task-notification',
        array $extraData = []
    ): void {
        $recipientIds = $this->recipientIds($recipientIds, $actor);

        if ($recipientIds === []) {
            return;
        }

        $taskRoute = $this->taskRoute($task);

        $this->notifications->send(
            type: $type,
            title: $title,
            message: $message,
            recipientIds: $recipientIds,
            notifiable: $task,
            data: [
                ...$extraData,
                'task_id' => $task->id,
                'module' => 'task',
                'related_type' => 'task',
                'related_id' => $task->id,
                'action_url' => $this->adminUrl($taskRoute),
                'route' => $taskRoute,
                'email_subject' => $title,
                'email_template' => $emailTemplate,
                'email_template_data' => [
                    ...$extraData,
                    'task' => $this->taskData($task),
                    'actor' => $this->actorData($actor),
                    'type' => $type,
                ],
            ],
            createdBy: $actor?->id,
            panel: 'admin',
            channels: ['database', 'email']
        );
    }

    private function commentRecipientIds(TaskManagementTask $task, TaskManagementComment $comment, ?User $actor): array
    {
        $collaboratorIds = $task->assignees()
            ->whereIn('role', [
                TaskManagementTaskAssignee::ROLE_ASSIGNEE,
                TaskManagementTaskAssignee::ROLE_COLLABORATOR,
            ])
            ->pluck('user_id');
        $watcherIds = $task->watchers()
            ->whereNull('muted_at')
            ->whereIn('notify_level', [
                TaskManagementTaskWatcher::NOTIFY_IMPORTANT,
                TaskManagementTaskWatcher::NOTIFY_ALL,
                TaskManagementTaskWatcher::NOTIFY_MENTIONS,
            ])
            ->pluck('user_id');

        $parentAuthorId = null;
        if ($comment->parent_id) {
            $parentAuthorId = TaskManagementComment::query()
                ->whereKey($comment->parent_id)
                ->value('staff_id');
        }

        return $this->recipientIds(
            collect([
                $task->assigned_to,
                $task->created_by,
                $task->updated_by,
                $parentAuthorId,
            ])
                ->merge($collaboratorIds)
                ->merge($watcherIds)
                ->all(),
            $actor
        );
    }

    private function recipientIds(array $recipientIds, ?User $actor = null): array
    {
        return collect($recipientIds)
            ->map(fn (mixed $id): int => (int) $id)
            ->filter()
            ->reject(fn (int $id): bool => $actor && $id === (int) $actor->id)
            ->unique()
            ->values()
            ->all();
    }

    private function taskData(TaskManagementTask $task): array
    {
        return [
            'id' => $task->id,
            'title' => $task->title ?: "#{$task->id}",
            'status' => $task->status,
            'priority' => $task->priority,
            'deadline_at' => $task->deadline_at?->toISOString(),
        ];
    }

    private function subtaskData(TaskManagementTask $subtask): array
    {
        return [
            'subtask' => [
                'id' => $subtask->id,
                'title' => $subtask->title ?: "#{$subtask->id}",
                'status' => $subtask->status,
                'assigned_to' => $subtask->assigned_to,
                'deadline_at' => $subtask->deadline_at?->toISOString(),
            ],
        ];
    }

    private function actorData(?User $actor): array
    {
        return [
            'id' => $actor?->id,
            'name' => $actor?->name,
            'email' => $actor?->email,
        ];
    }

    private function normalizeChannels(string $channel): array
    {
        $channels = collect(explode(',', $channel))
            ->map(fn (string $item): string => trim($item))
            ->filter()
            ->values()
            ->all();

        return $channels !== [] ? $channels : ['database'];
    }

    private function taskRoute(TaskManagementTask $task, ?TaskManagementComment $comment = null): string
    {
        $query = ['task' => $task->id];

        if ($comment) {
            $query['comment'] = $comment->id;
        }

        return 'task-management/tasks?'.http_build_query($query);
    }

    private function adminUrl(string $route): string
    {
        $adminPrefix = trim((string) config('app.admin_prefix'), '/');
        $path = ltrim($route, '/');

        return url($adminPrefix !== '' ? "{$adminPrefix}/{$path}" : $path);
    }

    private function label(string $value): string
    {
        return ucwords(str_replace('_', ' ', $value));
    }

    private function watcherEmailTemplate(): string
    {
        return <<<'BLADE'
<h2>{{ $title }}</h2>
<p>{!! $message !!}</p>
<p><strong>Task:</strong> {{ $task['title'] ?? 'Task' }}</p>
@if(!empty($actor['name']))
    <p><strong>Added by:</strong> {{ $actor['name'] }}</p>
@endif
@if(!empty($actionUrl))
    <p><a href="{{ $actionUrl }}">Open task</a></p>
@endif
BLADE;
    }
}
