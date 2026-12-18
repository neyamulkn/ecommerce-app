<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A review as shown publicly. The reviewer's email and request details are never exposed. */
class PublicReviewResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'title' => $this->title,
            'rating' => (int) $this->rating,
            'comment' => $this->comment,
            'images' => $this->whenLoaded('images', fn () => $this->images->map(fn ($image): array => [
                'id' => $image->id,
                'url' => $image->url,
                'thumbnail_url' => $image->thumb_url ?: $image->url,
            ])->values()),
            'breakdown' => $this->breakdown ?? [],
            'is_verified' => (bool) $this->is_verified,
            'helpful_count' => (int) $this->helpful_count,
            'reply' => $this->reply,
            'replied_at' => $this->replied_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
