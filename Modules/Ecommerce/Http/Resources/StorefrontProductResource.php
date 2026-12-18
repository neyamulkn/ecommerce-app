<?php

namespace Modules\Ecommerce\Http\Resources;

use App\Support\RichTextSanitizer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StorefrontProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $primaryCategory = $this->whenLoaded(
            'categories',
            fn () => $this->categories->firstWhere('pivot.is_primary', true),
        );
        $hasLoadedVariants = $this->relationLoaded('variants');
        $variantStock = $hasLoadedVariants
            ? (int) $this->variants->sum('stock')
            : (int) ($this->variant_stock ?? 0);
        $variantCount = $hasLoadedVariants
            ? $this->variants->count()
            : (int) ($this->variants_count ?? 0);
        $stockQuantity = $variantCount > 0 ? $variantStock : (int) $this->stock;
        $extensions = $this->resource->getAttribute('storefront_extensions');
        $extensions = is_array($extensions) ? $extensions : [];
        $canPurchase = (bool) data_get($extensions, 'purchase_access.can_purchase', true);

        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'short_description' => $this->short_description,
            'product_type' => $this->product_type,
            'product_structure' => $this->product_structure,
            'regular_price' => $this->regular_price,
            'sale_price' => $this->sale_price,
            'sku' => $this->sku,
            'condition' => $this->condition,
            'brand' => $this->brand,
            'tags' => $this->tags ?? [],
            'thumbnail' => $hasLoadedVariants
                ? $this->thumbnailMedia?->url
                : ($this->thumbnailMedia?->thumb_url ?: $this->thumbnailMedia?->url),
            'feature_image_alt' => $this->feature_image_alt,
            'is_featured' => $this->is_featured,
            'rating_average' => $this->rating_average !== null ? round((float) $this->rating_average, 1) : null,
            'reviews_count' => (int) ($this->reviews_count ?? 0),
            'purchasable' => $this->visibility === 'public' && $canPurchase,
            'manage_stock' => $this->manage_stock,
            'allow_backorders' => $this->allow_backorders,
            'stock_quantity' => $stockQuantity,
            'in_stock' => ! $this->manage_stock || $stockQuantity > 0 || $this->allow_backorders,
            'variants_count' => $variantCount,
            'category' => $primaryCategory ? [
                'id' => $primaryCategory->id,
                'name' => $primaryCategory->name,
                'slug' => $primaryCategory->slug,
            ] : null,
            ...$extensions,
            ...($hasLoadedVariants ? $this->detailsData($request) : []),
        ];
    }

    private function detailsData(Request $request): array
    {
        return [
            'description' => RichTextSanitizer::sanitize($this->description),
            'gallery' => $this->whenLoaded('gallery', fn () => $this->gallery
                ->map(fn ($media) => $media->url)
                ->filter()
                ->values()),
            'video_source' => $this->video_source,
            'video_url' => $this->video_url,
            'minimum_order_quantity' => (int) $this->minimum_order_quantity,
            'maximum_order_quantity' => $this->maximum_order_quantity,
            'unit' => $this->unit,
            'shipping_type' => $this->shipping_type,
            'shipping_cost' => $this->shipping_cost,
            'shipping_time' => $this->shipping_time,
            'shipping_class' => $this->shipping_class,
            'handling_time' => $this->handling_time,
            'warranty_profile' => $this->warranty_profile,
            'return_profile' => $this->return_profile,
            'cancellation_policy' => $this->cancellation_policy,
            'variation_attributes' => $this->variation_attributes ?? [],
            'variants' => $this->variants->map(fn ($variant) => [
                'id' => $variant->id,
                'combination' => $variant->combination,
                'sku' => $variant->sku,
                'regular_price' => $variant->regular_price,
                'sale_price' => $variant->sale_price,
                'stock' => (int) $variant->stock,
                'image' => $variant->image,
            ])->values(),
            'specifications' => $this->specifications ?? [],
            'meta_title' => $this->meta_title,
            'meta_description' => $this->meta_description,
        ];
    }
}
