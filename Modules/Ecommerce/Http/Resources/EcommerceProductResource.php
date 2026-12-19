<?php

namespace Modules\Ecommerce\Http\Resources;

use App\Support\ModuleStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EcommerceProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $primaryCategory = $this->whenLoaded('categories', fn () => $this->categories->firstWhere('pivot.is_primary', true));

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'short_description' => $this->short_description,
            'description' => $this->description,
            'product_type' => $this->product_type,
            'cost_price' => $this->cost_price,
            'regular_price' => $this->regular_price,
            'sale_price' => $this->sale_price,
            'sku' => $this->sku,
            'barcode' => $this->barcode,
            'condition' => $this->condition,
            'stock' => $this->stock,
            'low_stock_threshold' => $this->low_stock_threshold,
            'unit' => $this->unit,
            'manage_stock' => $this->manage_stock,
            'allow_backorders' => $this->allow_backorders,
            'minimum_order_quantity' => $this->minimum_order_quantity,
            'maximum_order_quantity' => $this->maximum_order_quantity,
            'maximum_per_customer' => $this->maximum_per_customer,
            'categories' => [
                'primary' => $primaryCategory ? [
                    'id' => $primaryCategory->id,
                    'name' => $primaryCategory->name,
                    'slug' => $primaryCategory->slug,
                    'parent_id' => $primaryCategory->parent_id,
                ] : null,
                'additional' => [],
            ],
            'brand' => $this->brand,
            'seller_id' => $this->when(ModuleStatus::enabled('multi-vendor'), fn () => $this->seller_id),
            'collections' => $this->whenLoaded('collections', fn () => $this->collections->map(fn ($collection) => [
                'id' => $collection->id,
                'name' => $collection->name,
                'slug' => $collection->slug,
            ])),
            'collection_ids' => $this->whenLoaded('collections', fn () => $this->collections->pluck('id')->values()),
            'tags' => $this->tags ?? [],
            'thumbnail_media_id' => $this->thumbnail_media_id,
            'thumbnail' => $this->thumbnailMedia?->url,
            'feature_image_alt' => $this->feature_image_alt,
            'gallery' => $this->whenLoaded('gallery', fn () => $this->gallery->map(fn ($media) => [
                'id' => $media->id,
                'url' => $media->url,
                'thumb_url' => $media->thumb_url,
                'alt_text' => $media->pivot?->alt_text ?? $media->alt_text,
            ])->values()),
            'video_source' => $this->video_source,
            'video_url' => $this->video_url,
            'shipping_type' => $this->shipping_type,
            'shipping_cost' => $this->shipping_cost,
            'shipping_time' => $this->shipping_time,
            'shipping_class' => $this->shipping_class,
            'handling_time' => $this->handling_time,
            'weight' => $this->weight,
            'length' => $this->length,
            'width' => $this->width,
            'height' => $this->height,
            'package_weight' => $this->package_weight,
            'package_length' => $this->package_length,
            'package_width' => $this->package_width,
            'package_height' => $this->package_height,
            'hs_code' => $this->hs_code,
            'contains_battery' => $this->contains_battery,
            'is_fragile' => $this->is_fragile,
            'cod_allowed' => $this->cod_allowed,
            'warranty_profile' => $this->warranty_profile,
            'return_profile' => $this->return_profile,
            'cancellation_policy' => $this->cancellation_policy,
            'digital_file_type' => $this->digital_file_type,
            'digital_file_url' => $this->digital_file_url,
            'variation_attributes' => $this->variation_attributes ?? [],
            'variants' => $this->whenLoaded('variants', fn () => $this->variants->map(fn ($variant) => [
                'id' => $variant->id,
                'combination' => $variant->combination,
                'sku' => $variant->sku,
                'barcode' => $variant->barcode,
                'cost_price' => $variant->cost_price,
                'regular_price' => $variant->regular_price,
                'sale_price' => $variant->sale_price,
                'stock' => $variant->stock,
                'low_stock_threshold' => $variant->low_stock_threshold,
                'weight' => $variant->weight,
                'image_media_id' => $variant->image_media_id,
                'image' => $variant->image,
                'is_active' => $variant->is_active,
            ])),
            'variants_count' => $this->whenCounted('variants'),
            'variant_stock' => $this->when(isset($this->variant_stock), fn () => (int) $this->variant_stock),
            'specifications' => $this->specifications ?? [],
            'extensions' => $this->extensions ?? [],
            'meta_title' => $this->meta_title,
            'meta_description' => $this->meta_description,
            'status' => $this->status,
            'visibility' => $this->visibility,
            'is_featured' => $this->is_featured,
            'created_at' => $this->created_at?->toDateTimeString(),
            'updated_at' => $this->updated_at?->toDateTimeString(),
        ];
    }
}
