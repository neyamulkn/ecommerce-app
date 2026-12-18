<?php

namespace Modules\BusinessShowcase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusinessShowcaseProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $title = $this->meta_title ?: $this->title;
        $description = $this->meta_description ?: $this->short_description;
        $image = $this->featured_image ?: $this->gallery->first()?->url;

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'href' => "/projects/{$this->slug}",
            'short_description' => $this->short_description,
            'content' => $this->when($this->getAttribute('include_details'), $this->content),
            'featured_image' => $image,
            'started_at' => $this->started_at?->toDateString(),
            'completed_at' => $this->completed_at?->toDateString(),
            'is_featured' => $this->is_featured,
            'gallery' => $this->when(
                $this->getAttribute('include_details') && $this->relationLoaded('gallery'),
                fn () => $this->gallery->map(fn ($media) => [
                    'id' => $media->id,
                    'url' => $media->url,
                    'thumb_url' => $media->thumb_url,
                    'alt_text' => $media->pivot->alt_text ?: $this->title,
                ])
            ),
            'whatsapp_url' => $this->when($this->getAttribute('include_details'), $this->getAttribute('whatsapp_url')),
            'seo' => $this->when($this->getAttribute('include_details'), [
                'title' => $title,
                'description' => $description,
                'canonical_url' => url("/projects/{$this->slug}"),
                'robots' => 'index, follow',
                'og_title' => $title,
                'og_description' => $description,
                'og_image' => $image,
            ]),
        ];
    }
}
