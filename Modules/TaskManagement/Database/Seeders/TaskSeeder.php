<?php

namespace Modules\TaskManagement\Database\Seeders;

use App\Models\ActivityTimeline;
use App\Models\Media;
use App\Models\SettingOption;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Models\TaskManagementTaskAssignee;
use Modules\TaskManagement\Models\TaskManagementTaskWatcher;

class TaskSeeder extends Seeder
{
    private const TIMELINE_KEYS = [
        'demo-created',
        'demo-task-update',
        'demo-checklist',
    ];

    public function run(): void
    {
        DB::transaction(function (): void {
            $staffIds = $this->staffIds();

            if ($staffIds === []) {
                return;
            }

            $ownerId = $staffIds[0];
            $mediaIds = Media::query()->oldest('id')->limit(4)->pluck('id')->all();

            $this->deleteDemoTasks();

            foreach ($this->tasks() as $index => $taskData) {
                $task = TaskManagementTask::query()->create($this->taskPayload(
                    data: $taskData,
                    ownerId: $ownerId,
                    assignedTo: $this->staffId($staffIds, $index),
                ));

                $this->seedAssignees($task, $staffIds, $ownerId, $index);
                $this->seedWatchers($task, $staffIds, $ownerId, $index, $taskData['watchers'] ?? 1);
                $this->seedTags($task, $taskData['tags'] ?? []);
                $this->seedChecklist($task, $taskData['checklist'] ?? [], $staffIds, $ownerId);
                $this->seedSubtasks($task, $taskData['subtasks'] ?? [], $staffIds, $ownerId, $index);
                $this->seedComments($task, $taskData['comments'] ?? [], $staffIds);
                $this->seedReminders($task, $taskData['reminders'] ?? [], $staffIds);
                $this->seedActivity($task, $taskData['activity'] ?? [], $staffIds);
                $this->seedAttachments($task, $mediaIds, $ownerId);
            }

            $this->seedTimelineActivities($ownerId);
        });
    }

    private function seedTimelineActivities(?int $userId): void
    {
        if (! DB::getSchemaBuilder()->hasTable('activity_timelines')) {
            return;
        }

        TaskManagementTask::query()
            ->whereNull('parent_id')
            ->whereJsonContains('metadata->seeded', true)
            ->orderBy('deadline_at')
            ->limit(6)
            ->get()
            ->each(function (TaskManagementTask $task, int $index) use ($userId): void {
                $this->replaceTimeline($task, [
                    [
                        'module_key' => 'task_management',
                        'user_id' => $task->created_by ?: $userId,
                        'group' => 'task',
                        'type' => 'task_created',
                        'key' => 'demo-created',
                        'event_key' => 'task_management.task_created',
                        'title' => 'Task Created',
                        'description' => $task->title,
                        'data' => [
                            'seeded' => true,
                            'task_id' => $task->id,
                            'priority' => $task->priority,
                            'deadline_at' => $task->deadline_at?->toIso8601String(),
                        ],
                        'icon' => 'ClipboardCheck',
                        'color' => 'violet',
                        'created_at' => now()->subDays(4)->addHours($index),
                    ],
                    [
                        'module_key' => 'task_management',
                        'user_id' => $task->updated_by ?: $userId,
                        'group' => 'status',
                        'type' => 'status_updated',
                        'key' => 'demo-task-update',
                        'event_key' => 'task_management.status_updated',
                        'title' => 'Task Status Updated',
                        'description' => "Task is currently {$task->status}.",
                        'data' => [
                            'seeded' => true,
                            'status' => $task->status,
                            'assigned_to' => $task->assigned_to,
                        ],
                        'icon' => 'CheckCircle2',
                        'color' => $this->statusColor($task->status),
                        'created_at' => now()->subDays(2)->addHours($index),
                    ],
                    [
                        'module_key' => 'task_management',
                        'user_id' => $task->assigned_to ?: $userId,
                        'group' => 'checklist',
                        'type' => 'checklist_updated',
                        'key' => 'demo-checklist',
                        'event_key' => 'task_management.checklist_updated',
                        'title' => 'Checklist Progress Updated',
                        'description' => 'Demo checklist, comment, and reminder data were prepared.',
                        'data' => [
                            'seeded' => true,
                            'checklist_total' => $task->checklists()->count(),
                            'checklist_completed' => $task->checklists()->where('is_completed', true)->count(),
                            'comment_count' => $task->comments()->count(),
                        ],
                        'icon' => 'ListChecks',
                        'color' => 'cyan',
                        'created_at' => now()->subHours(20 - $index),
                    ],
                ]);
            });
    }

    private function replaceTimeline(TaskManagementTask $task, array $items): void
    {
        ActivityTimeline::query()
            ->where('subject_type', $task->getMorphClass())
            ->where('subject_id', $task->getKey())
            ->whereIn('key', self::TIMELINE_KEYS)
            ->delete();

        foreach ($items as $item) {
            $createdAt = $item['created_at'] ?? now();
            unset($item['created_at']);

            ActivityTimeline::query()->create([
                ...$item,
                'subject_type' => $task->getMorphClass(),
                'subject_id' => $task->getKey(),
                'visibility' => ActivityTimeline::VISIBILITY_INTERNAL,
            ])->forceFill([
                'created_at' => $createdAt,
                'updated_at' => $createdAt,
            ])->saveQuietly();
        }
    }

    private function statusColor(?string $status): string
    {
        return match ($status) {
            'completed' => 'emerald',
            'blocked' => 'red',
            'todo' => 'amber',
            'review' => 'indigo',
            default => 'sky',
        };
    }

    private function deleteDemoTasks(): void
    {
        DB::table('task_management_tasks')
            ->whereNotNull('parent_id')
            ->whereIn('title', $this->demoTaskTitles())
            ->delete();

        DB::table('task_management_tasks')
            ->whereNull('parent_id')
            ->whereIn('title', $this->demoTaskTitles())
            ->delete();
    }

    private function demoTaskTitles(): array
    {
        return collect($this->tasks())
            ->flatMap(fn (array $task): array => [
                $task['title'],
                ...collect($task['subtasks'] ?? [])->pluck('title')->all(),
            ])
            ->all();
    }

    private function taskPayload(array $data, int $ownerId, int $assignedTo, ?int $parentId = null): array
    {
        return [
            'parent_id' => $parentId,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'priority' => $data['priority'] ?? $this->defaultPriority(),
            'status' => $data['status'] ?? 'todo',
            'start_at' => $data['start_at'] ?? null,
            'deadline_at' => $data['deadline_at'] ?? null,
            'completed_at' => $data['completed_at'] ?? null,
            'remind_at' => $data['remind_at'] ?? null,
            'assigned_to' => $assignedTo,
            'created_by' => $ownerId,
            'updated_by' => $ownerId,
            'metadata' => [
                'seeded' => true,
                'demo' => true,
                ...($data['metadata'] ?? []),
            ],
        ];
    }

    private function seedAssignees(TaskManagementTask $task, array $staffIds, int $ownerId, int $offset): void
    {
        $assignees = [
            [$task->assigned_to, TaskManagementTaskAssignee::ROLE_ASSIGNEE],
            [$this->staffId($staffIds, $offset + 1), TaskManagementTaskAssignee::ROLE_COLLABORATOR],
        ];

        collect($assignees)
            ->filter(fn (array $assignee): bool => filled($assignee[0]))
            ->unique(fn (array $assignee): string => "{$assignee[0]}:{$assignee[1]}")
            ->each(fn (array $assignee): mixed => $task->assignees()->create([
                'user_id' => $assignee[0],
                'role' => $assignee[1],
                'assigned_by' => $ownerId,
            ]));
    }

    private function defaultPriority(): ?string
    {
        return SettingOption::query()
            ->forModule('task_management')
            ->forGroup('priorities')
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->value('key');
    }

    private function seedWatchers(TaskManagementTask $task, array $staffIds, int $ownerId, int $offset, int $watcherCount = 1): void
    {
        collect(range(0, max(0, $watcherCount - 1)))
            ->map(fn (int $index): ?int => $this->staffId($staffIds, $offset + 2 + $index))
            ->filter()
            ->unique()
            ->reject(fn (int $userId): bool => (int) $userId === (int) $task->assigned_to)
            ->each(fn (int $userId, int $index): mixed => $task->watchers()->create([
                'user_id' => $userId,
                'added_by' => $ownerId,
                'watched_at' => now()->subDays($index + 1),
                'seen_at' => now()->subHours($index + 4),
                'last_seen_at' => now()->subHours($index + 1),
                'notify_level' => $index === 0 ? TaskManagementTaskWatcher::NOTIFY_IMPORTANT : TaskManagementTaskWatcher::NOTIFY_MENTIONS,
                'muted_at' => null,
            ]));
    }

    private function seedTags(TaskManagementTask $task, array $tagKeys): void
    {
        if ($tagKeys === []) {
            return;
        }

        $tagIds = SettingOption::query()
            ->where('module', 'task_management')
            ->where('group', 'tags')
            ->whereIn('key', $tagKeys)
            ->pluck('id')
            ->all();

        $task->tags()->sync($tagIds);
    }

    private function seedChecklist(TaskManagementTask $task, array $items, array $staffIds, int $ownerId): void
    {
        foreach (array_values($items) as $index => $item) {
            $completed = (bool) ($item['completed'] ?? false);

            $task->checklists()->create([
                'title' => $item['title'],
                'is_completed' => $completed,
                'completed_at' => $completed ? now()->subHours(6 - min($index, 4)) : null,
                'completed_by' => $completed ? $this->staffId($staffIds, $index) : null,
                'created_by' => $ownerId,
                'updated_by' => $ownerId,
                'sort_order' => $index + 1,
            ]);
        }
    }

    private function seedSubtasks(TaskManagementTask $task, array $subtasks, array $staffIds, int $ownerId, int $offset): void
    {
        foreach (array_values($subtasks) as $index => $subtaskData) {
            $subtask = TaskManagementTask::query()->create($this->taskPayload(
                data: $subtaskData,
                ownerId: $ownerId,
                assignedTo: $this->staffId($staffIds, $offset + $index + 1),
                parentId: $task->id,
            ));

            $subtask->assignees()->create([
                'user_id' => $subtask->assigned_to,
                'role' => TaskManagementTaskAssignee::ROLE_ASSIGNEE,
                'assigned_by' => $ownerId,
            ]);

            if (! empty($subtaskData['note'])) {
                $subtask->comments()->create([
                    'staff_id' => $subtask->assigned_to,
                    'body' => $subtaskData['note'],
                    'is_pinned' => false,
                ]);
            }

            $subtask->activityLogs()->create([
                'user_id' => $ownerId,
                'event' => 'subtask_created',
                'label' => 'Subtask created',
                'properties' => [
                    'status' => $subtask->status,
                    'parent_task' => $task->title,
                ],
            ]);
        }
    }

    private function seedComments(TaskManagementTask $task, array $comments, array $staffIds): void
    {
        foreach (array_values($comments) as $index => $commentData) {
            $comment = $task->comments()->create([
                'staff_id' => $this->staffId($staffIds, $index),
                'body' => $commentData['body'],
                'is_pinned' => (bool) ($commentData['pinned'] ?? false),
            ]);

            foreach ($commentData['replies'] ?? [] as $replyIndex => $reply) {
                $task->comments()->create([
                    'parent_id' => $comment->id,
                    'staff_id' => $this->staffId($staffIds, $index + $replyIndex + 1),
                    'body' => $reply,
                    'is_pinned' => false,
                ]);
            }
        }
    }

    private function seedReminders(TaskManagementTask $task, array $reminders, array $staffIds): void
    {
        foreach (array_values($reminders) as $index => $reminder) {
            $task->reminders()->create([
                'user_id' => $this->staffId($staffIds, $index),
                'remind_at' => $reminder['remind_at'],
                'channel' => $reminder['channel'] ?? 'database',
                'status' => $reminder['status'] ?? 'pending',
                'description' => $reminder['description'] ?? null,
                'metadata' => [
                    'seeded' => true,
                ],
            ]);
        }
    }

    private function seedActivity(TaskManagementTask $task, array $items, array $staffIds): void
    {
        foreach (array_values($items) as $index => $item) {
            $task->activityLogs()->create([
                'user_id' => $this->staffId($staffIds, $index),
                'event' => $item['event'],
                'label' => $item['label'],
                'properties' => $item['properties'] ?? [],
            ]);
        }
    }

    private function seedAttachments(TaskManagementTask $task, array $mediaIds, int $ownerId): void
    {
        foreach (array_slice($mediaIds, 0, 2) as $index => $mediaId) {
            $task->attachments()->create([
                'media_id' => $mediaId,
                'uploaded_by' => $ownerId,
                'sort_order' => $index + 1,
            ]);
        }
    }

    private function staffIds(): array
    {
        $ids = User::query()
            ->where('user_type', 'admin')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        if ($ids !== []) {
            return $ids;
        }

        return User::query()
            ->orderBy('id')
            ->pluck('id')
            ->all();
    }

    private function staffId(array $staffIds, int $index): ?int
    {
        if ($staffIds === []) {
            return null;
        }

        return $staffIds[$index % count($staffIds)];
    }

    private function tasks(): array
    {
        return [
            [
                'title' => 'Prepare corporate gift order ORD-10482 for dispatch',
                'description' => 'Pick, pack, and quality-check the 120-unit corporate gift order and confirm missing items before courier pickup.',
                'priority' => 'urgent',
                'status' => 'in_progress',
                'start_at' => now()->startOfDay()->addHours(9),
                'deadline_at' => now()->addDay()->startOfDay()->addHours(15),
                'remind_at' => now()->startOfDay()->addHours(8)->addMinutes(30),
                'tags' => ['packing', 'documents', 'urgent'],
                'watchers' => 2,
                'checklist' => [
                    ['title' => 'Pick items from warehouse shelves', 'completed' => true],
                    ['title' => 'Verify payment and invoice amount', 'completed' => true],
                    ['title' => 'Print invoices and packing slips'],
                    ['title' => 'Confirm gift wrap and branding requirements'],
                ],
                'subtasks' => [
                    [
                        'title' => 'Verify stock availability',
                        'description' => 'Confirm every SKU in the order is in stock and not reserved for another order.',
                        'priority' => 'high',
                        'status' => 'completed',
                        'start_at' => now()->subDay()->startOfDay()->addHours(11),
                        'deadline_at' => now()->startOfDay()->addHours(12),
                        'completed_at' => now()->startOfDay()->addHours(10),
                        'note' => 'All SKUs checked. Two units were moved from the Chattogram warehouse.',
                    ],
                    [
                        'title' => 'Prepare courier handover checklist',
                        'description' => 'List parcel count, weights, and delivery addresses for the courier pickup.',
                        'priority' => 'medium',
                        'status' => 'review',
                        'start_at' => now()->startOfDay()->addHours(12),
                        'deadline_at' => now()->addDay()->startOfDay()->addHours(11),
                        'note' => 'Draft checklist is ready for supervisor review.',
                    ],
                    [
                        'title' => 'Collect missing delivery address confirmation',
                        'description' => 'Customer has not yet confirmed the second office delivery address.',
                        'priority' => 'high',
                        'status' => 'blocked',
                        'start_at' => now()->startOfDay()->addHours(13),
                        'deadline_at' => now()->startOfDay()->addHours(18),
                        'note' => 'Blocked until customer shares the confirmation.',
                    ],
                ],
                'comments' => [
                    [
                        'body' => 'Customer confirmed the delivery date. Please prioritize the payment verification today.',
                        'pinned' => true,
                        'replies' => ['Payment received and matched with the order invoice.'],
                    ],
                    ['body' => 'Courier pickup slots are available tomorrow afternoon.'],
                ],
                'reminders' => [
                    [
                        'remind_at' => now()->addHours(2),
                        'description' => 'Call customer for missing delivery address confirmation.',
                    ],
                ],
                'activity' => [
                    ['event' => 'task_created', 'label' => 'Task created'],
                    ['event' => 'checklist_updated', 'label' => 'Checklist updated', 'properties' => ['completed' => 2, 'total' => 4]],
                    ['event' => 'subtask_status_changed', 'label' => 'Subtask status changed', 'properties' => ['status' => 'blocked']],
                ],
            ],
            [
                'title' => 'Finalize wholesale order payment follow-up',
                'description' => 'Coordinate with accounts and customer support to close the pending balance on the March wholesale order.',
                'priority' => 'high',
                'status' => 'todo',
                'start_at' => now()->addDay()->startOfDay()->addHours(10),
                'deadline_at' => now()->addDays(2)->startOfDay()->addHours(16),
                'remind_at' => now()->addDay()->startOfDay()->addHours(9),
                'tags' => ['payment', 'follow_up'],
                'checklist' => [
                    ['title' => 'Match invoice amount with payment ledger'],
                    ['title' => 'Send payment reminder message'],
                    ['title' => 'Update customer profile after payment'],
                ],
                'subtasks' => [
                    [
                        'title' => 'Confirm pending amount with accounts',
                        'description' => 'Check ledger and confirm the exact outstanding balance.',
                        'priority' => 'medium',
                        'status' => 'todo',
                        'start_at' => now()->addDay()->startOfDay()->addHours(10),
                        'deadline_at' => now()->addDay()->startOfDay()->addHours(13),
                    ],
                    [
                        'title' => 'Prepare WhatsApp payment reminder',
                        'description' => 'Write a polite reminder with invoice number and payment channels.',
                        'priority' => 'medium',
                        'status' => 'todo',
                        'start_at' => now()->addDay()->startOfDay()->addHours(13),
                        'deadline_at' => now()->addDay()->startOfDay()->addHours(16),
                    ],
                ],
                'comments' => [
                    ['body' => 'Accounts asked for one final check before sending the payment reminder.'],
                ],
                'reminders' => [
                    [
                        'remind_at' => now()->addDay()->startOfDay()->addHours(11),
                        'description' => 'Send payment reminder after accounts confirmation.',
                    ],
                ],
                'activity' => [
                    ['event' => 'task_created', 'label' => 'Task created'],
                    ['event' => 'assignee_added', 'label' => 'Assignee added'],
                ],
            ],
            [
                'title' => 'Review pending return requests',
                'description' => 'Review open return requests and identify cases that need customer photos or pickup coordination.',
                'priority' => 'medium',
                'status' => 'review',
                'start_at' => now()->subDay()->startOfDay()->addHours(10),
                'deadline_at' => now()->addDay()->startOfDay()->addHours(17),
                'tags' => ['returns', 'client_pending'],
                'checklist' => [
                    ['title' => 'Check cases waiting for product photos', 'completed' => true],
                    ['title' => 'Confirm pickup address for approved returns'],
                    ['title' => 'Prepare pending customer call list'],
                ],
                'subtasks' => [
                    [
                        'title' => 'Call customers missing product photos',
                        'description' => 'Call the customers listed in the pending document sheet.',
                        'priority' => 'medium',
                        'status' => 'in_progress',
                        'start_at' => now()->startOfDay()->addHours(10),
                        'deadline_at' => now()->startOfDay()->addHours(17),
                    ],
                    [
                        'title' => 'Verify returned items received list',
                        'description' => 'Match the courier return list with the warehouse received register.',
                        'priority' => 'low',
                        'status' => 'review',
                        'start_at' => now()->addDay()->startOfDay()->addHours(10),
                        'deadline_at' => now()->addDay()->startOfDay()->addHours(15),
                    ],
                ],
                'comments' => [
                    ['body' => 'Three customers are still pending product photos. Marked them as client pending.'],
                    ['body' => 'Return list should be verified before issuing refunds.'],
                ],
                'activity' => [
                    ['event' => 'status_changed', 'label' => 'Task status changed', 'properties' => ['status' => 'review']],
                    ['event' => 'comment_added', 'label' => 'Comment posted'],
                ],
            ],
            [
                'title' => 'Complete Eid campaign order fulfilment',
                'description' => 'Close the Eid campaign fulfilment after checking dispatched parcels, tracking numbers, and customer notes.',
                'priority' => 'low',
                'status' => 'completed',
                'start_at' => now()->subDays(3)->startOfDay()->addHours(11),
                'deadline_at' => now()->subDay()->startOfDay()->addHours(17),
                'completed_at' => now()->subDay()->startOfDay()->addHours(16),
                'tags' => ['stock', 'quality_check'],
                'checklist' => [
                    ['title' => 'Upload courier tracking numbers', 'completed' => true],
                    ['title' => 'Share dispatch report with store manager', 'completed' => true],
                    ['title' => 'Confirm customer support contact for delivery issues', 'completed' => true],
                ],
                'subtasks' => [
                    [
                        'title' => 'Send shipping confirmation to customers',
                        'description' => 'Email invoices, tracking links, and return policy notes.',
                        'priority' => 'low',
                        'status' => 'completed',
                        'start_at' => now()->subDays(2)->startOfDay()->addHours(10),
                        'deadline_at' => now()->subDay()->startOfDay()->addHours(12),
                        'completed_at' => now()->subDay()->startOfDay()->addHours(11),
                    ],
                ],
                'comments' => [
                    ['body' => 'Shipping confirmations sent and acknowledged by the store manager.', 'pinned' => true],
                ],
                'activity' => [
                    ['event' => 'task_completed', 'label' => 'Task completed', 'properties' => ['status' => 'completed']],
                    ['event' => 'attachment_added', 'label' => 'Attachment added'],
                ],
            ],
        ];
    }
}
