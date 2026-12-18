<?php

namespace Modules\OffersPromotions\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OfferItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'variant_id' => $this->variant_id,
            'seller_id' => $this->seller_id,
            'seller_name' => $this->seller_name,
            'status' => $this->status,
            'rejection_reason' => $this->rejection_reason,
            'offer_price' => $this->offer_price,
            'discount_percentage' => $this->discount_percentage,
            'offer_quantity' => $this->offer_quantity,
            'used_quantity' => (int) ($this->used_quantity ?? 0),
            'remaining_quantity' => $this->offer_quantity === null
                ? null
                : max(0, (int) $this->offer_quantity - (int) ($this->used_quantity ?? 0)),
            'per_customer_limit' => $this->per_customer_limit,
            'product' => $this->whenLoaded('product', fn (): ?array => $this->product ? [
                'id' => $this->product->id,
                'title' => $this->product->title,
                'sku' => $this->product->sku,
                'thumbnail' => $this->product->thumbnailMedia?->thumb_url
                    ?: $this->product->thumbnailMedia?->url,
                'regular_price' => $this->product->regular_price,
                'sale_price' => $this->product->sale_price,
                'stock' => (int) $this->product->stock,
                'stock_tracked' => (bool) $this->product->manage_stock,
                'allow_backorders' => (bool) $this->product->allow_backorders,
            ] : null),
            'variant' => $this->whenLoaded('variant', fn (): ?array => $this->variant ? [
                'id' => $this->variant->id,
                'sku' => $this->variant->sku,
                'regular_price' => $this->variant->regular_price,
                'sale_price' => $this->variant->sale_price,
                'stock' => (int) $this->variant->stock,
                'stock_tracked' => (bool) $this->product?->manage_stock,
                'allow_backorders' => (bool) $this->product?->allow_backorders,
            ] : null),
        ];
    }
}
