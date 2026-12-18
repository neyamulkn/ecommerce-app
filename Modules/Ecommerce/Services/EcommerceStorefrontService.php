<?php

namespace Modules\Ecommerce\Services;

use App\Models\Category;
use App\Models\Review;
use App\Support\ModuleStatus;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommerceStorefrontService
{
    /** The price a shopper pays: the sale price while it is below the regular price. */
    private const PRICE_SQL = 'CAST(CASE WHEN sale_price > 0 AND sale_price < regular_price THEN sale_price ELSE regular_price END AS DECIMAL(15,2))';

    public function __construct(private readonly EcommercePriceResolver $prices) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $products = $this->applyListFilters($this->productCardQuery(), $filters)
            ->paginate(min(48, max(1, (int) ($filters['per_page'] ?? 12))));

        $this->attachVariantSummaries(collect($products->items()));

        return $products;
    }

    /**
     * Shopper filters and sorting for a product card query (search, categories, brands, price, discount, stock,
     * rating, sale, featured). Shared by the shop page and offer pages, so both filter the same way.
     */
    public function applyListFilters(Builder $query, array $filters): Builder
    {
        $categoryIds = $this->categoryIdsForSlugs(self::listFilter($filters['category'] ?? null));
        $brands = self::listFilter($filters['brand'] ?? null);

        return $query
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
            ->when($brands, fn (Builder $query) => $query->whereIn('brand', $brands))
            ->when(isset($filters['min_price']), fn (Builder $query) => $query->whereRaw(self::PRICE_SQL.' >= CAST(? AS DECIMAL(15,2))', [(float) $filters['min_price']]))
            ->when(isset($filters['max_price']), fn (Builder $query) => $query->whereRaw(self::PRICE_SQL.' <= CAST(? AS DECIMAL(15,2))', [(float) $filters['max_price']]))
            ->when($filters['min_discount'] ?? null, fn (Builder $query, $percent) => $query
                ->whereRaw('sale_price > 0 AND sale_price < regular_price AND (regular_price - sale_price) * 100 >= regular_price * ?', [(float) $percent]))
            ->when($filters['in_stock'] ?? false, fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('manage_stock', false)
                ->orWhere('allow_backorders', true)
                ->orWhere('stock', '>', 0)
                ->orWhereHas('variants', fn (Builder $variants) => $variants->where('is_active', true)->where('stock', '>', 0))))
            ->when($filters['min_rating'] ?? null, fn (Builder $query, $rating) => $query->where(
                Review::query()
                    ->selectRaw('AVG(rating)')
                    ->whereColumn('reviewable_id', 'ecommerce_products.id')
                    ->where('reviewable_type', (new EcommerceProduct)->getMorphClass())
                    ->where('status', 'approved'),
                '>=',
                (int) $rating,
            ))
            ->when($filters['on_sale'] ?? false, fn (Builder $query) => $query->whereNotNull('sale_price')
                ->where('sale_price', '>', 0)
                ->whereColumn('sale_price', '<', 'regular_price'))
            ->when($filters['featured'] ?? false, fn (Builder $query) => $query->where('is_featured', true))
            ->tap(fn (Builder $query) => $this->applySorting($query, $filters['sort'] ?? 'latest'));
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

    /**
     * Categories, brands and price range for filters. With `$products` (a product query, e.g. one offer's products)
     * only the categories and brands those products use are listed, with their parent categories.
     */
    public function filterOptions(?Builder $products = null): array
    {
        $categoryIds = null;
        if ($products) {
            $allCategories = Category::query()->where('module_key', 'ecommerce')->where('status', true)->get(['id', 'parent_id']);
            $used = DB::table('ecommerce_product_categories')
                ->whereIn('product_id', (clone $products)->reorder()->select('ecommerce_products.id'))
                ->distinct()
                ->pluck('category_id')
                ->all();
            $categoryIds = $used;
            // Keep each used category's parents, so the list still shows as a tree.
            $parents = $allCategories->pluck('parent_id', 'id');
            foreach ($used as $id) {
                while (($id = $parents[$id] ?? null) && ! in_array($id, $categoryIds, true)) {
                    $categoryIds[] = $id;
                }
            }
        }
        $scope = fn () => $products ? clone $products : $this->visibleProducts();

        return [
            'categories' => Category::query()
                ->where('module_key', 'ecommerce')
                ->where('status', true)
                ->when($categoryIds !== null, fn ($query) => $query->whereIn('id', $categoryIds))
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'parent_id', 'name', 'slug', 'icon']),
            'brands' => $scope()
                ->reorder()
                ->select('brand')
                ->whereNotNull('brand')
                ->where('brand', '<>', '')
                ->distinct()
                ->orderBy('brand')
                ->pluck('brand')
                ->values(),
            'price' => (function () use ($scope): array {
                $range = $scope()->reorder()->select([])->selectRaw('MIN('.self::PRICE_SQL.') as min_price, MAX('.self::PRICE_SQL.') as max_price')->toBase()->first();

                return ['min' => (float) floor((float) ($range->min_price ?? 0)), 'max' => (float) ceil((float) ($range->max_price ?? 0))];
            })(),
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

    public function applySorting(Builder $query, string $sort): void
    {
        match ($sort) {
            'name' => $query->orderBy('title'),
            'price_low' => $query->orderByRaw(self::PRICE_SQL.' asc'),
            'price_high' => $query->orderByRaw(self::PRICE_SQL.' desc'),
            'rating' => $query->orderByDesc('rating_average')->orderByDesc('reviews_count'),
            // Biggest saving first: products without a sale price sort last.
            'discount' => $query->orderByRaw('CASE WHEN sale_price > 0 AND sale_price < regular_price THEN (regular_price - sale_price) / regular_price ELSE 0 END desc')->latest('id'),
            default => $query->latest('id'),
        };
    }

    /** "a,b" or ["a", "b"] → ["a", "b"]; empty → []. */
    private static function listFilter(mixed $value): array
    {
        $values = is_array($value) ? $value : explode(',', (string) $value);

        return array_values(array_unique(array_filter(array_map('trim', $values), fn ($item) => $item !== '')));
    }

    /** The selected categories and all their sub-categories; null when none is selected. */
    private function categoryIdsForSlugs(array $slugs): ?array
    {
        if ($slugs === []) {
            return null;
        }

        $categories = Category::query()
            ->where('module_key', 'ecommerce')
            ->where('status', true)
            ->get(['id', 'parent_id', 'slug']);
        $ids = $categories->whereIn('slug', $slugs)->pluck('id')->all();

        if ($ids === []) {
            return [0];
        }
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
