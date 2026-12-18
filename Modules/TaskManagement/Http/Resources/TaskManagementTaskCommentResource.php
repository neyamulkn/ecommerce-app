<?php

namespace Modules\TaskManagement\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskManagementTaskCommentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'task_id' => $this->task_id,
            'parent_id' => $this->parent_id,
            'body' => $this->body,
            'is_pinned' => (bool) $this->is_pinned,
            'author' => [
                'id' => $this->staff?->id,
                'name' => $this->staff?->name,
                'email' => $this->staff?->email,
                'avatar' => $this->staff?->photo_url,
            ],
            'attachments' => $this->attachments->map(function ($attachment): array {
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
                ];
            })->filter(fn (array $attachment): bool => filled($attachment['url']))->values(),
            'replies' => TaskManagementTaskCommentResource::collection($this->whenLoaded('replies')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
