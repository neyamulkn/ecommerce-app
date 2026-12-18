<?php

namespace Modules\BusinessShowcase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusinessShowcaseEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'entry_type' => $this->entry_type,
            'title' => $this->title,
            'slug' => $this->slug,
            'short_description' => $this->short_description,
            'content' => $this->content,
            'featured_image' => $this->featured_image,
            'website_url' => $this->website_url,
            'started_at' => $this->started_at?->toDateString(),
            'completed_at' => $this->completed_at?->toDateString(),
            'status' => $this->status,
            'is_featured' => $this->is_featured,
            'sort_order' => $this->sort_order,
            'meta_title' => $this->meta_title,
            'meta_description' => $this->meta_description,
            'extra_data' => $this->extra_data ?? [],
            'gallery' => $this->whenLoaded('gallery', fn () => $this->gallery->map(fn ($media) => [
                'id' => $media->id,
                'name' => $media->title ?: $media->original_name,
                'url' => $media->url,
                'thumb_url' => $media->thumb_url,
                'sort_order' => $media->pivot->sort_order,
            ])),
            'created_at' => $this->created_at?->toDateTimeString(),
            'updated_at' => $this->updated_at?->toDateTimeString(),
        ];
    }
}
