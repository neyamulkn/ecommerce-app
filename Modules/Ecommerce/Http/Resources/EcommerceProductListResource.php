<?php

namespace Modules\Ecommerce\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EcommerceProductListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $primaryCategory = $this->whenLoaded(
            'categories',
            fn () => $this->categories->firstWhere('pivot.is_primary', true),
        );

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'product_type' => $this->product_type,
            'product_structure' => $this->product_structure,
            'sku' => $this->sku,
            'thumbnail' => $this->thumbnailMedia?->thumb_url ?: $this->thumbnailMedia?->url,
            'regular_price' => $this->regular_price,
            'sale_price' => $this->sale_price,
            'stock' => (int) $this->stock,
            'low_stock_threshold' => (int) $this->low_stock_threshold,
            'categories' => [
                'primary' => $primaryCategory ? [
                    'id' => $primaryCategory->id,
                    'name' => $primaryCategory->name,
                ] : null,
            ],
            'status' => $this->status,
            'visibility' => $this->visibility,
            'variants_count' => (int) ($this->variants_count ?? 0),
            'variant_stock' => (int) ($this->variant_stock ?? 0),
        ];
    }
}
