<?php

namespace Modules\TaskManagement\Services;

use App\Models\User;
use App\Services\Modules\ModuleOptionService;
use App\Support\ModuleStatus;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\TaskManagement\Models\TaskManagementReminder;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Models\TaskManagementTaskAssignee;

class TaskManagementTaskReminderService
{
    public function __construct(
        private readonly TaskManagementTaskService $tasks,
        private readonly TaskManagementNotificationService $notifications,
        private readonly ModuleOptionService $moduleRecords,
    ) {}

    public function list(TaskManagementTask $task, ?User $user = null): Collection
    {
        $this->tasks->authorizeAccess($task, $user);

        return $task->reminders()
            ->with('user:id,name,email,photo')
            ->orderBy('remind_at')
            ->get();
    }

    public function create(TaskManagementTask $task, array $data, ?User $user = null): TaskManagementReminder
    {
        $this->tasks->authorizeAccess($task, $user);
        $data = TimezoneDateTime::normalizeFields($data, ['remind_at']);

        return DB::transaction(function () use ($task, $data, $user): TaskManagementReminder {
            $reminder = $task->reminders()->create([
                'user_id' => $data['user_id'] ?? null,
                'remind_at' => $data['remind_at'],
                'channel' => $data['channel'] ?? 'database',
                'status' => $data['status'] ?? TaskManagementReminder::STATUS_PENDING,
                'description' => $data['description'] ?? null,
                'metadata' => $data['metadata'] ?? null,
            ]);

            $this->tasks->recordActivity($task, 'reminder_added', 'Reminder added', $user?->id, [
                'reminder_id' => $reminder->id,
                'remind_at' => $reminder->remind_at?->toISOString(),
            ]);

            $this->syncTaskNextReminder($task);

            return $this->freshReminder($reminder);
        });
    }

    public function update(TaskManagementTask $task, TaskManagementReminder $reminder, array $data, ?User $user = null): TaskManagementReminder
    {
        $this->authorizeReminder($task, $reminder, $user);

        $data = TimezoneDateTime::normalizeFields($data, ['remind_at']);

        return DB::transaction(function () use ($task, $reminder, $data, $user): TaskManagementReminder {
            $reminder->update([
                'user_id' => $data['user_id'] ?? null,
                'remind_at' => $data['remind_at'],
                'channel' => $data['channel'] ?? $reminder->channel ?? 'database',
                'status' => $data['status'] ?? $reminder->status,
                'description' => $data['description'] ?? null,
                'metadata' => $data['metadata'] ?? null,
            ]);

            $this->tasks->recordActivity($task, 'reminder_updated', 'Reminder updated', $user?->id, [
                'reminder_id' => $reminder->id,
                'remind_at' => $reminder->remind_at?->toISOString(),
            ]);

            $this->syncTaskNextReminder($task);

            return $this->freshReminder($reminder);
        });
    }

    public function delete(TaskManagementTask $task, TaskManagementReminder $reminder, ?User $user = null): void
    {
        $this->authorizeReminder($task, $reminder, $user);

        DB::transaction(function () use ($task, $reminder, $user): void {
            $reminderId = $reminder->id;
            $reminder->delete();

            $this->tasks->recordActivity($task, 'reminder_removed', 'Reminder removed', $user?->id, [
                'reminder_id' => $reminderId,
            ]);

            $this->syncTaskNextReminder($task);
        });
    }

    public function sendDueReminders(): int
    {
        if (! $this->moduleEnabled('task-management')) {
            return 0;
        }

        $sent = 0;

        TaskManagementReminder::query()
            ->with(['task.assignedStaff:id,name,email,photo'])
            ->whereNull('sent_at')
            ->where('status', TaskManagementReminder::STATUS_PENDING)
            ->where('remind_at', '<=', now())
            ->orderBy('remind_at')
            ->limit(100)
            ->get()
            ->each(function (TaskManagementReminder $reminder) use (&$sent): void {
                $task = $reminder->task;

                if (! $task || ! $this->relatedModuleActive($task)) {
                    $reminder->update(['status' => TaskManagementReminder::STATUS_SKIPPED]);

                    return;
                }

                $recipientIds = $this->recipientIds($task, $reminder);

                if ($recipientIds === []) {
                    $reminder->update(['status' => TaskManagementReminder::STATUS_SKIPPED]);

                    return;
                }

                $this->notifications->reminderTriggered($task, $reminder, $recipientIds);

                $reminder->update([
                    'sent_at' => now(),
                    'status' => TaskManagementReminder::STATUS_SENT,
                ]);

                $this->tasks->recordActivity($task, 'reminder_sent', 'Reminder sent', null, [
                    'reminder_id' => $reminder->id,
                    'recipient_ids' => $recipientIds,
                ]);

                $sent++;
            });

        return $sent;
    }

    private function authorizeReminder(TaskManagementTask $task, TaskManagementReminder $reminder, ?User $user): void
    {
        $this->tasks->authorizeAccess($task, $user);

        if ((int) $reminder->task_id !== (int) $task->id) {
            throw ValidationException::withMessages([
                'reminder' => 'The selected reminder does not belong to this task.',
            ]);
        }
    }

    private function freshReminder(TaskManagementReminder $reminder): TaskManagementReminder
    {
        return $reminder->refresh()->load('user:id,name,email,photo');
    }

    private function syncTaskNextReminder(TaskManagementTask $task): void
    {
        $nextReminder = $task->reminders()
            ->whereNull('sent_at')
            ->where('status', TaskManagementReminder::STATUS_PENDING)
            ->where('remind_at', '>=', now())
            ->orderBy('remind_at')
            ->value('remind_at');

        $task->forceFill(['remind_at' => $nextReminder])->save();
    }

    private function recipientIds(TaskManagementTask $task, TaskManagementReminder $reminder): array
    {
        if ($reminder->user_id) {
            return [(int) $reminder->user_id];
        }

        $collaborators = $task->assignees()
            ->whereIn('role', [
                TaskManagementTaskAssignee::ROLE_ASSIGNEE,
                TaskManagementTaskAssignee::ROLE_COLLABORATOR,
            ])
            ->pluck('user_id');

        return collect([$task->assigned_to])
            ->merge($collaborators)
            ->filter()
            ->map(fn (mixed $id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    private function moduleEnabled(string $slug): bool
    {
        return ModuleStatus::enabled($slug);
    }

    private function relatedModuleActive(TaskManagementTask $task): bool
    {
        $relatedType = (string) $task->related_type;

        if ($relatedType === '') {
            return true;
        }

        return $this->moduleRecords->hasRelatedRecordType($relatedType);
    }
}
