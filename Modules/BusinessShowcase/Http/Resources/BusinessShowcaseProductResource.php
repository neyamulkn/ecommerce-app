<?php

namespace Modules\BusinessShowcase\Http\Resources;

use App\Http\Resources\Admin\CategoryResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusinessShowcaseProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'category_id' => $this->category_id,
            'category' => new CategoryResource($this->whenLoaded('category')),
            'brand_id' => $this->brand_id,
            'brand' => new BusinessShowcaseBrandResource($this->whenLoaded('brand')),
            'name' => $this->name,
            'slug' => $this->slug,
            'sku' => $this->sku,
            'model' => $this->model,
            'short_description' => $this->short_description,
            'description' => $this->description,
            'price' => $this->price,
            'show_price' => $this->show_price,
            'thumbnail' => $this->thumbnail,
            'video_type' => $this->video_type,
            'video_url' => $this->video_url,
            'status' => $this->status,
            'is_featured' => $this->is_featured,
            'inquiry_mode' => $this->inquiry_mode,
            'inquiry_value' => $this->inquiry_value,
            'meta_title' => $this->meta_title,
            'meta_description' => $this->meta_description,
            'gallery' => $this->whenLoaded('gallery', fn () => $this->gallery->map(fn ($media) => [
                'id' => $media->id,
                'name' => $media->title ?: $media->original_name,
                'url' => $media->url,
                'thumb_url' => $media->thumb_url,
                'alt_text' => $media->pivot->alt_text,
                'sort_order' => $media->pivot->sort_order,
            ])),
            'specifications' => $this->whenLoaded('specifications', fn () => $this->specifications->map(fn ($specification) => [
                'id' => $specification->id,
                'group_name' => $specification->group_name,
                'label' => $specification->label,
                'value' => $specification->value,
                'sort_order' => $specification->sort_order,
            ])),
            'related_products' => $this->whenLoaded('relatedProducts', fn () => $this->relatedProducts->map(fn ($product) => [
                'id' => $product->id,
                'name' => $product->name,
                'slug' => $product->slug,
                'thumbnail' => $product->thumbnail,
            ])),
            'created_at' => $this->created_at?->toDateTimeString(),
            'updated_at' => $this->updated_at?->toDateTimeString(),
        ];
    }
}
