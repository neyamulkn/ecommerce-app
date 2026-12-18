<?php

namespace Modules\Ecommerce\Services;

use App\Models\Category;
use App\Support\ModuleStatus;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommerceStorefrontService
{
    public function __construct(private readonly EcommercePriceResolver $prices) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $categoryIds = $this->categoryIdsForSlug($filters['category'] ?? null);

        $products = $this->productCardQuery()
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('short_description', 'like', "%{$search}%")
                        ->orWhere('sku', 'like', "%{$search}%")
                        ->orWhere('brand', 'like', "%{$search}%");
                });
            })
            ->when($categoryIds, fn (Builder $query) => $query->whereHas(
                'categories',
                fn (Builder $query) => $query->whereIn('categories.id', $categoryIds),
            ))
            ->when($filters['brand'] ?? null, fn (Builder $query, string $brand) => $query->where('brand', $brand))
            ->when($filters['on_sale'] ?? false, fn (Builder $query) => $query->whereNotNull('sale_price')
                ->where('sale_price', '>', 0)
                ->whereColumn('sale_price', '<', 'regular_price'))
            ->when($filters['featured'] ?? false, fn (Builder $query) => $query->where('is_featured', true))
            ->tap(fn (Builder $query) => $this->applySorting($query, $filters['sort'] ?? 'latest'))
            ->paginate(min(48, max(1, (int) ($filters['per_page'] ?? 12))));

        $this->attachVariantSummaries(collect($products->items()));

        return $products;
    }

    public function findBySlug(string $slug): EcommerceProduct
    {
        return $this->visibleProducts()
            ->where('slug', $slug)
            ->with([
                'categories:id,name,slug,parent_id',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
                'gallery:id,storage_profile_id,disk,path,thumbnail_path',
                'variants' => fn ($query) => $query
                    ->where('is_active', true)
                    ->with('imageMedia:id,storage_profile_id,disk,path,thumbnail_path'),
            ])
            ->firstOrFail();
    }

    public function attachPricingExtensions(
        Collection $products,
        Request $request,
        bool $includeDetails = false,
    ): Collection {
        $this->prices->attachExtensions($products, $request, $includeDetails);

        // Detail-only thumbnails; pricing, cart and product-card queries stay lean.
        if ($includeDetails) {
            $ids = $products->flatMap(fn ($product) => collect(data_get($product->getAttribute('storefront_extensions'), 'bundle.choices',
                data_get($product->getAttribute('storefront_extensions'), 'bundle.components', [])))->pluck('product_id'))->unique();
            if ($ids->isNotEmpty()) {
                $components = EcommerceProduct::query()->whereIn('id', $ids)
                    ->with('thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path')
                    ->when($products->contains(fn ($product) => data_get($product->getAttribute('storefront_extensions'), 'bundle.bundle_type') === 'mix_match'),
                        fn ($query) => $query->with(['categories' => fn ($categories) => $categories->where('status', true)->select(['categories.id', 'name', 'slug'])]))
                    ->get(['id', 'slug', 'brand', 'thumbnail_media_id'])->keyBy('id');
                foreach ($products as $product) {
                    $extensions = $product->getAttribute('storefront_extensions');
                    foreach (['components', 'choices'] as $key) {
                        if (! isset($extensions['bundle'][$key])) {
                            continue;
                        }
                        $extensions['bundle'][$key] = array_map(function ($item) use ($components, $key) {
                            $component = $components->get($item['product_id']);
                            $media = $component?->thumbnailMedia;
                            return [...$item, 'slug' => $component?->slug,
                                'thumbnail' => $media?->thumb_url ?: $media?->url,
                                ...($key === 'choices' ? ['brand' => $component?->brand,
                                    'categories' => $component?->categories->map(fn ($category) => [
                                        'id' => $category->id, 'name' => $category->name, 'slug' => $category->slug,
                                    ])->values()->all() ?? []] : [])];
                        }, $extensions['bundle'][$key]);
                    }
                    $product->setAttribute('storefront_extensions', $extensions);
                }
            }
        }

        return $products;
    }

    public function productCardQuery(): Builder
    {
        return $this->visibleProducts()
            ->select([
                'id', 'title', 'slug', 'short_description', 'product_type', 'product_structure',
                'regular_price', 'sale_price', 'sku', 'condition', 'brand',
                'tags', 'thumbnail_media_id', 'feature_image_alt',
                'is_featured', 'visibility', 'manage_stock', 'allow_backorders',
                'stock', 'variation_attributes', 'extensions',
            ])
            ->when(ModuleStatus::enabled('multi-vendor'), fn ($query) => $query->addSelect('seller_id'))
            ->with([
                'categories:id,name,slug,parent_id',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            ])
            ->withAvg('approvedReviews as rating_average', 'rating')
            ->withCount('approvedReviews as reviews_count');
    }

    public function prepareProductCards(Collection $products, Request $request): Collection
    {
        $this->attachVariantSummaries($products);

        return $this->attachPricingExtensions($products, $request);
    }

    public function filterOptions(): array
    {
        return [
            'categories' => Category::query()
                ->where('module_key', 'ecommerce')
                ->where('status', true)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'parent_id', 'name', 'slug', 'icon']),
            'brands' => $this->visibleProducts()
                ->whereNotNull('brand')
                ->where('brand', '<>', '')
                ->distinct()
                ->orderBy('brand')
                ->pluck('brand')
                ->values(),
        ];
    }

    private function visibleProducts(): Builder
    {
        return $this->applyVisibility(EcommerceProduct::query());
    }

    private function attachVariantSummaries(Collection $products): void
    {
        $variantProductIds = $products
            ->filter(fn (EcommerceProduct $product): bool => ! empty($product->variation_attributes))
            ->pluck('id');

        if ($variantProductIds->isEmpty()) {
            return;
        }

        $summaries = EcommerceProductVariant::query()
            ->whereIn('product_id', $variantProductIds)
            ->where('is_active', true)
            ->selectRaw('product_id, COUNT(*) as variants_count, COALESCE(SUM(stock), 0) as variant_stock')
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $products->each(function (EcommerceProduct $product) use ($summaries): void {
            $summary = $summaries->get($product->id);
            $product->setAttribute('variants_count', (int) ($summary?->variants_count ?? 0));
            $product->setAttribute('variant_stock', (int) ($summary?->variant_stock ?? 0));
        });
    }

    private function applyVisibility(Builder $query): Builder
    {
        return $query
            ->where('status', 'published')
            ->whereIn('visibility', ['public', 'catalog']);
    }

    private function applySorting(Builder $query, string $sort): void
    {
        match ($sort) {
            'name' => $query->orderBy('title'),
            'price_low' => $query->orderByRaw('COALESCE(sale_price, regular_price) asc'),
            'price_high' => $query->orderByRaw('COALESCE(sale_price, regular_price) desc'),
            // Biggest saving first: products without a sale price sort last.
            'discount' => $query->orderByRaw('CASE WHEN sale_price > 0 AND sale_price < regular_price THEN (regular_price - sale_price) / regular_price ELSE 0 END desc')->latest('id'),
            default => $query->latest('id'),
        };
    }

    private function categoryIdsForSlug(?string $slug): ?array
    {
        if (! $slug) {
            return null;
        }

        $categories = Category::query()
            ->where('module_key', 'ecommerce')
            ->where('status', true)
            ->get(['id', 'parent_id', 'slug']);
        $selected = $categories->firstWhere('slug', $slug);

        if (! $selected) {
            return [0];
        }

        $ids = [$selected->id];
        do {
            $children = $categories
                ->whereIn('parent_id', $ids)
                ->pluck('id')
                ->diff($ids)
                ->values()
                ->all();
            $ids = [...$ids, ...$children];
        } while ($children !== []);

        return array_values(array_unique($ids));
    }
}
