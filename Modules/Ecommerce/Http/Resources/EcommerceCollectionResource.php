<?php

namespace Modules\Ecommerce\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EcommerceCollectionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'image' => $this->image,
            'mode' => $this->mode,
            'visibility' => $this->visibility,
            'status' => $this->status,
            'rules' => $this->rules ?? [],
            'sort_order' => $this->sort_order,
            'products_count' => $this->when(isset($this->products_count), fn (): int => (int) $this->products_count),
            'product_ids' => $this->whenLoaded('products', fn () => $this->products->pluck('id')->values()),
            'created_at' => $this->created_at?->toDateTimeString(),
            'updated_at' => $this->updated_at?->toDateTimeString(),
        ];
    }
}
