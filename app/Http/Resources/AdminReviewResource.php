<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminReviewResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'module_key' => $this->module_key,
            'reviewable_id' => $this->reviewable_id,
            // What was reviewed: {title, url}, or null when the record (or its module) is gone.
            'subject' => $this->getAttribute('subject_summary'),
            'name' => $this->name,
            'email' => $this->email,
            'title' => $this->title,
            'comment' => $this->comment,
            'rating' => (int) $this->rating,
            'breakdown' => $this->breakdown ?? [],
            'status' => $this->status,
            'is_verified' => (bool) $this->is_verified,
            'reply' => $this->reply,
            'replied_at' => $this->replied_at?->toIso8601String(),
            'approved_at' => $this->approved_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'images_count' => $this->whenCounted('images'),
            'images' => $this->whenLoaded('images', fn () => $this->images->map(fn ($image): array => [
                'id' => $image->id,
                'url' => $image->url,
                'thumbnail_url' => $image->thumb_url ?: $image->url,
            ])->values()),
        ];
    }
}
