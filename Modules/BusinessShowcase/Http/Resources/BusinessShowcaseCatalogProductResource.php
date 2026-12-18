<?php

namespace Modules\BusinessShowcase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusinessShowcaseCatalogProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $title = $this->meta_title ?: $this->name;
        $description = $this->meta_description ?: $this->short_description;
        $image = $this->thumbnail ?: $this->gallery->first()?->url;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'href' => "/products/{$this->slug}",
            'sku' => $this->sku,
            'model' => $this->model,
            'short_description' => $this->short_description,
            'description' => $this->when($this->relationLoaded('specifications'), $this->description),
            'price' => $this->show_price ? $this->price : null,
            'currency' => $this->getAttribute('currency'),
            'show_price' => $this->show_price,
            'thumbnail' => $this->thumbnail ?: $this->gallery->first()?->url,
            'has_video' => filled($this->video_url),
            'video_type' => $this->when($this->relationLoaded('specifications'), $this->video_type),
            'video_url' => $this->when($this->relationLoaded('specifications'), $this->video_url),
            'is_featured' => $this->is_featured,
            'category' => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id,
                'name' => $this->category->name,
                'slug' => $this->category->slug,
            ] : null),
            'brand' => $this->whenLoaded('brand', fn () => $this->brand ? [
                'id' => $this->brand->id,
                'name' => $this->brand->name,
                'slug' => $this->brand->slug,
                'logo' => $this->brand->logo,
            ] : null),
            'gallery' => $this->whenLoaded('gallery', fn () => $this->gallery->map(fn ($media) => [
                'id' => $media->id,
                'url' => $media->url,
                'thumb_url' => $media->thumb_url,
                'alt_text' => $media->pivot->alt_text ?: $this->name,
            ])),
            'specifications' => $this->whenLoaded('specifications', fn () => $this->specifications->map(fn ($specification) => [
                'group_name' => $specification->group_name,
                'label' => $specification->label,
                'value' => $specification->value,
            ])),
            'whatsapp_url' => $this->getAttribute('whatsapp_url'),
            'meta_title' => $this->meta_title,
            'meta_description' => $this->meta_description,
            'seo' => [
                'title' => $title,
                'description' => $description,
                'canonical_url' => null,
                'robots' => 'index, follow',
                'og_title' => $title,
                'og_description' => $description,
                'og_image' => $image,
            ],
            'review_summary' => [
                'count' => (int) ($this->approved_reviews_count ?? 0),
                'average' => round((float) ($this->approved_reviews_avg_rating ?? 0), 1),
            ],
        ];
    }
}
