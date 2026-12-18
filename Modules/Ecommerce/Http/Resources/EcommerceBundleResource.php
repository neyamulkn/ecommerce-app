<?php

namespace Modules\Ecommerce\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EcommerceBundleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'title' => $this->title, 'slug' => $this->slug,
            'sku' => $this->sku, 'status' => $this->status, 'visibility' => $this->visibility,
            'regular_price' => $this->regular_price, 'sale_price' => $this->sale_price,
            'short_description' => $this->short_description, 'description' => $this->description,
            'thumbnail_media_id' => $this->thumbnail_media_id, 'feature_image' => $this->whenLoaded('thumbnailMedia', fn () => $this->feature_image),
            'variants' => $this->whenLoaded('variants', fn () => $this->variants->map(fn ($variant) => [
                'id' => $variant->id, 'sku' => $variant->sku, 'combination' => $variant->combination,
                'regular_price' => $variant->regular_price, 'sale_price' => $variant->sale_price,
            ])),
            'bundle' => $this->whenLoaded('bundle', fn () => [
                'bundle_type' => $this->bundle->bundle_type,
                'required_items' => $this->bundle->required_items,
                'allow_repeated_items' => $this->bundle->allow_repeated_items,
                'pricing_type' => $this->bundle->pricing_type,
                'pricing_value' => $this->bundle->pricing_value,
                'items' => $this->bundle->items->map(fn ($item) => [
                    'id' => $item->id, 'component_product_id' => $item->component_product_id,
                    'component_variant_id' => $item->component_variant_id,
                    'variant_policy' => $item->variant_policy, 'quantity' => $item->quantity,
                    'product' => new self($item->product),
                ]),
            ]),
        ];
    }
}
