<?php

namespace Modules\BusinessShowcase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusinessShowcaseServiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $title = $this->meta_title ?: $this->title;
        $description = $this->meta_description ?: $this->short_description;
        $image = $this->featured_image ?: $this->gallery->first()?->url;
        $includeDetails = (bool) $this->getAttribute('include_details');

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'href' => "/services/{$this->slug}",
            'short_description' => $this->short_description,
            'content' => $this->when($includeDetails, $this->content),
            'featured_image' => $image,
            'is_featured' => $this->is_featured,
            'extra_data' => [
                'temperature' => $this->extra_data['temperature'] ?? null,
                'function' => $this->extra_data['function'] ?? null,
                'suitable_for' => $this->extra_data['suitable_for'] ?? null,
                'industry_icon' => $this->extra_data['industry_icon'] ?? null,
                'key_activities' => $this->extra_data['key_activities'] ?? null,
                'deliverables' => $this->extra_data['deliverables'] ?? null,
            ],
            'gallery' => $this->when(
                $includeDetails && $this->relationLoaded('gallery'),
                fn () => $this->gallery->map(fn ($media) => [
                    'id' => $media->id,
                    'url' => $media->url,
                    'thumb_url' => $media->thumb_url,
                    'alt_text' => $media->pivot->alt_text ?: $this->title,
                ])
            ),
            'whatsapp_url' => $this->when($includeDetails, $this->getAttribute('whatsapp_url')),
            'seo' => $this->when($includeDetails, [
                'title' => $title,
                'description' => $description,
                'canonical_url' => url("/services/{$this->slug}"),
                'robots' => 'index, follow',
                'og_title' => $title,
                'og_description' => $description,
                'og_image' => $image,
            ]),
        ];
    }
}
