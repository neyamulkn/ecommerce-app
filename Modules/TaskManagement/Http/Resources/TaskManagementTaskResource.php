<?php

namespace Modules\TaskManagement\Http\Resources;

use App\Services\Modules\ModuleOptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskManagementTaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'parent_id' => $this->parent_id,
            'title' => $this->title,
            'description' => $this->description,
            'related_type' => $this->related_type,
            'related_id' => $this->related_id,
            'related_record' => app(ModuleOptionService::class)->relatedRecordOption(
                (string) $this->related_type,
                $this->related_id
            ),
            'priority' => $this->priority,
            'status' => $this->status,
            'sort_order' => $this->sort_order,
            'start_at' => $this->start_at?->toISOString(),
            'deadline_at' => $this->deadline_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
            'remind_at' => $this->remind_at?->toISOString(),
            'reminder_sent_at' => $this->reminder_sent_at?->toISOString(),
            'assigned_to' => $this->assigned_to,
            'assigned_staff' => $this->whenLoaded('assignedStaff', fn (): ?array => $this->assignedStaff ? [
                'id' => $this->assignedStaff->id,
                'name' => $this->assignedStaff->name,
                'email' => $this->assignedStaff->email,
                'avatar' => $this->assignedStaff->photo_url,
            ] : null),
            'created_by' => $this->created_by,
            'updated_by' => $this->updated_by,
            'metadata' => $this->metadata,
            'parent_task' => $this->whenLoaded('parentTask', fn (): ?array => $this->parentTask ? [
                'id' => $this->parentTask->id,
                'title' => $this->parentTask->title,
                'status' => $this->parentTask->status,
                'priority' => $this->parentTask->priority,
                'deadline_at' => $this->parentTask->deadline_at?->toISOString(),
            ] : null),
            'subtasks' => $this->whenLoaded('subtasks', fn () => $this->subtasks->map(fn ($subtask): array => [
                'id' => $subtask->id,
                'parent_id' => $subtask->parent_id,
                'title' => $subtask->title,
                'description' => $subtask->description,
                'status' => $subtask->status,
                'deadline_at' => $subtask->deadline_at?->toISOString(),
                'assigned_to' => $subtask->assigned_to,
                'assigned_staff' => $subtask->assignedStaff ? [
                    'id' => $subtask->assignedStaff->id,
                    'name' => $subtask->assignedStaff->name,
                    'email' => $subtask->assignedStaff->email,
                    'avatar' => $subtask->assignedStaff->photo_url,
                ] : null,
                'assignees' => $subtask->assignees->map(fn ($assignee): array => [
                    'id' => $assignee->id,
                    'user_id' => $assignee->user_id,
                    'role' => $assignee->role,
                    'user' => $assignee->user ? [
                        'id' => $assignee->user->id,
                        'name' => $assignee->user->name,
                        'email' => $assignee->user->email,
                        'avatar' => $assignee->user->photo_url,
                    ] : null,
                ])->values(),
                'created_at' => $subtask->created_at?->toISOString(),
                'updated_at' => $subtask->updated_at?->toISOString(),
            ])->values()),
            'assignees' => $this->whenLoaded('assignees', fn () => $this->assignees->map(fn ($assignee): array => [
                'id' => $assignee->id,
                'user_id' => $assignee->user_id,
                'role' => $assignee->role,
                'assigned_by' => $assignee->assigned_by,
                'user' => $assignee->user ? [
                    'id' => $assignee->user->id,
                    'name' => $assignee->user->name,
                    'email' => $assignee->user->email,
                    'avatar' => $assignee->user->photo_url,
                ] : null,
                'created_at' => $assignee->created_at?->toISOString(),
            ])->values()),
            'watchers' => $this->whenLoaded('watchers', fn () => $this->watchers->map(fn ($watcher): array => [
                'id' => $watcher->id,
                'user_id' => $watcher->user_id,
                'added_by' => $watcher->added_by,
                'notify_level' => $watcher->notify_level,
                'watched_at' => $watcher->watched_at?->toISOString(),
                'seen_at' => $watcher->seen_at?->toISOString(),
                'last_seen_at' => $watcher->last_seen_at?->toISOString(),
                'muted_at' => $watcher->muted_at?->toISOString(),
                'user' => $watcher->user ? [
                    'id' => $watcher->user->id,
                    'name' => $watcher->user->name,
                    'email' => $watcher->user->email,
                    'avatar' => $watcher->user->photo_url,
                ] : null,
                'added_by_user' => $watcher->addedBy ? [
                    'id' => $watcher->addedBy->id,
                    'name' => $watcher->addedBy->name,
                    'email' => $watcher->addedBy->email,
                    'avatar' => $watcher->addedBy->photo_url,
                ] : null,
                'created_at' => $watcher->created_at?->toISOString(),
                'updated_at' => $watcher->updated_at?->toISOString(),
            ])->values()),
            'checklists' => $this->whenLoaded('checklists', fn () => $this->checklists->map(fn ($item): array => [
                'id' => $item->id,
                'title' => $item->title,
                'is_completed' => (bool) $item->is_completed,
                'completed' => (bool) $item->is_completed,
                'completed_at' => $item->completed_at?->toISOString(),
                'completed_by' => $item->completed_by,
                'created_by' => $item->created_by,
                'updated_by' => $item->updated_by,
                'sort_order' => $item->sort_order,
                'created_at' => $item->created_at?->toISOString(),
                'updated_at' => $item->updated_at?->toISOString(),
            ])->values()),
            'tags' => $this->whenLoaded('tags', fn () => $this->tags->map(fn ($tag): array => [
                'id' => $tag->id,
                'name' => $tag->name,
                'slug' => $tag->key,
                'key' => $tag->key,
                'color' => $tag->color,
            ])->values()),
            'tag_ids' => $this->whenLoaded('tags', fn () => $this->tags->pluck('id')->values()),
            'attachments' => $this->whenLoaded('attachments', fn () => $this->attachments->map(function ($attachment): array {
                $media = $attachment->media;

                return [
                    'id' => $attachment->id,
                    'media_id' => $attachment->media_id,
                    'url' => $media?->url,
                    'thumb_url' => $media?->thumb_url,
                    'name' => $media?->original_name,
                    'type' => $media?->mime_type,
                    'size' => $media?->size,
                    'size_bytes' => $media?->size_bytes,
                    'uploaded_by' => $attachment->uploaded_by,
                    'uploaded_staff' => $attachment->uploadedBy ? [
                        'id' => $attachment->uploadedBy->id,
                        'name' => $attachment->uploadedBy->name,
                        'email' => $attachment->uploadedBy->email,
                        'avatar' => $attachment->uploadedBy->photo_url,
                    ] : null,
                    'created_at' => $attachment->created_at?->toISOString(),
                ];
            })->filter(fn (array $attachment): bool => filled($attachment['url']))->values()),
            'reminders' => TaskManagementTaskReminderResource::collection($this->whenLoaded('reminders')),
            'activity_logs' => TaskManagementTaskActivityLogResource::collection($this->whenLoaded('activityLogs')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
