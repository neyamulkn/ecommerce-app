<?php

namespace Modules\BusinessShowcase\Services;

use App\Models\Category;
use App\Services\CurrencyService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Modules\BusinessShowcase\Models\BusinessShowcaseBrand;
use Modules\BusinessShowcase\Models\BusinessShowcaseProduct;
use Modules\BusinessShowcase\Models\BusinessShowcaseProductReview;

class BusinessShowcaseCatalogService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly BusinessShowcaseProductReviewNotificationService $reviewNotifications,
    ) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $products = $this->publishedQuery()
            ->with(['category:id,name,slug,module_key', 'brand:id,name,slug,logo', 'gallery'])
            ->withCount('approvedReviews')
            ->withAvg('approvedReviews', 'rating')
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('short_description', 'like', "%{$search}%")
                        ->orWhere('sku', 'like', "%{$search}%")
                        ->orWhere('model', 'like', "%{$search}%");
                });
            })
            ->when($filters['category'] ?? null, function (Builder $query, string $category): void {
                $query->whereHas('category', fn (Builder $query) => $query
                    ->where('module_key', 'business-showcase')
                    ->where(fn (Builder $query) => $query->where('slug', $category)->orWhere('id', $category)));
            })
            ->when($filters['brand'] ?? null, function (Builder $query, string $brand): void {
                $query->whereHas('brand', fn (Builder $query) => $query
                    ->where(fn (Builder $query) => $query->where('slug', $brand)->orWhere('id', $brand)));
            })
            ->when(isset($filters['featured']), fn (Builder $query) => $query->where('is_featured', (bool) $filters['featured']))
            ->orderByDesc('is_featured')
            ->latest('published_at')
            ->latest('id')
            ->paginate((int) ($filters['per_page'] ?? 12));

        $this->setCurrency($products->getCollection());

        return $products;
    }

    public function details(string $slug): BusinessShowcaseProduct
    {
        $product = $this->publishedQuery()
            ->with([
                'category:id,name,slug,module_key',
                'brand:id,name,slug,logo',
                'gallery',
                'specifications',
            ])
            ->withCount('approvedReviews')
            ->withAvg('approvedReviews', 'rating')
            ->where('slug', $slug)
            ->firstOrFail();

        $product->setAttribute('whatsapp_url', $this->whatsappUrl($product));
        $product->setAttribute('currency', $this->currencies->defaultCode());

        return $product;
    }

    public function related(BusinessShowcaseProduct $product, int $limit = 8): Collection
    {
        if (! $product->category_id) {
            return collect();
        }

        $related = $this->publishedQuery()
            ->with(['category:id,name,slug,module_key', 'brand:id,name,slug,logo', 'gallery'])
            ->withCount('approvedReviews')
            ->withAvg('approvedReviews', 'rating')
            ->where('category_id', $product->category_id)
            ->where('id', '!=', $product->id)
            ->orderByDesc('is_featured')
            ->latest('published_at')
            ->limit(min(max($limit, 1), 8))
            ->get();

        $this->setCurrency($related);

        return $related;
    }

    public function reviews(BusinessShowcaseProduct $product, int $perPage = 10): LengthAwarePaginator
    {
        return $product->approvedReviews()
            ->latest('approved_at')
            ->latest('id')
            ->paginate(min(max($perPage, 1), 50));
    }

    public function submitReview(BusinessShowcaseProduct $product, array $data): BusinessShowcaseProductReview
    {
        $review = $product->reviews()->create([...$data, 'status' => 'pending']);

        $this->reviewNotifications->submitted($review);

        return $review;
    }

    public function seo(BusinessShowcaseProduct $product): array
    {
        $title = $product->meta_title ?: $product->name;
        $description = $product->meta_description ?: $product->short_description;
        $canonicalUrl = url("/products/{$product->slug}");
        $image = $product->thumbnail ?: $product->gallery->first()?->url;
        $images = $product->gallery->pluck('url')
            ->prepend($product->thumbnail)
            ->filter()
            ->map(fn (string $url): string => str_starts_with($url, 'http') ? $url : url($url))
            ->unique()
            ->values()
            ->all();

        return [
            'title' => $title,
            'description' => $description,
            'robots' => 'index,follow',
            'canonical_url' => $canonicalUrl,
            'og_type' => 'product',
            'og_title' => $title,
            'og_description' => $description,
            'og_image' => $image,
            'twitter_card' => $image ? 'summary_large_image' : 'summary',
            'structured_data' => array_filter([
                '@context' => 'https://schema.org',
                '@type' => 'Product',
                'name' => $product->name,
                'description' => $description,
                'image' => $images ?: null,
                'sku' => $product->sku,
                'model' => $product->model,
                'category' => $product->category?->name,
                'brand' => $product->brand ? ['@type' => 'Brand', 'name' => $product->brand->name] : null,
                'aggregateRating' => $product->approved_reviews_count > 0 ? [
                    '@type' => 'AggregateRating',
                    'ratingValue' => round((float) $product->approved_reviews_avg_rating, 1),
                    'reviewCount' => (int) $product->approved_reviews_count,
                ] : null,
                'url' => $canonicalUrl,
            ], fn (mixed $value): bool => $value !== null && $value !== ''),
        ];
    }

    public function filters(): array
    {
        $categoryCounts = $this->publishedQuery()
            ->whereNotNull('category_id')
            ->selectRaw('category_id, COUNT(*) as aggregate')
            ->groupBy('category_id')
            ->pluck('aggregate', 'category_id');
        $categoryImages = $this->publishedQuery()
            ->whereIn('category_id', $categoryCounts->keys())
            ->whereNotNull('thumbnail')
            ->orderByDesc('is_featured')
            ->latest('published_at')
            ->get(['category_id', 'thumbnail'])
            ->unique('category_id')
            ->pluck('thumbnail', 'category_id');

        return [
            'categories' => Category::query()
                ->where('module_key', 'business-showcase')
                ->where('status', true)
                ->whereIn('id', $categoryCounts->keys())
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'name', 'slug', 'description', 'image', 'thumb_image'])
                ->map(fn (Category $category): array => [
                    'id' => $category->id,
                    'name' => $category->name,
                    'slug' => $category->slug,
                    'description' => $category->description,
                    'image' => $category->image
                        ?: $category->thumb_image
                        ?: $categoryImages->get($category->id),
                    'products_count' => (int) $categoryCounts->get($category->id, 0),
                ])
                ->values(),
            'brands' => BusinessShowcaseBrand::query()
                ->where('status', true)
                ->whereHas('products', fn (Builder $query) => $this->applyPublishedScope($query))
                ->withCount(['products' => fn (Builder $query) => $this->applyPublishedScope($query)])
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'name', 'slug', 'logo']),
        ];
    }

    public function categories(): Collection
    {
        $categoryCounts = $this->publishedQuery()
            ->whereNotNull('category_id')
            ->selectRaw('category_id, COUNT(*) as aggregate')
            ->groupBy('category_id')
            ->pluck('aggregate', 'category_id');
        $categoryImages = $this->publishedQuery()
            ->whereNotNull('category_id')
            ->whereNotNull('thumbnail')
            ->orderByDesc('is_featured')
            ->latest('published_at')
            ->get(['category_id', 'thumbnail'])
            ->unique('category_id')
            ->pluck('thumbnail', 'category_id');

        return Category::query()
            ->where('module_key', 'business-showcase')
            ->where('status', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'name', 'slug', 'description', 'image', 'thumb_image'])
            ->map(fn (Category $category): array => [
                'id' => $category->id,
                'name' => $category->name,
                'slug' => $category->slug,
                'description' => $category->description,
                'image' => $category->image
                    ?: $category->thumb_image
                    ?: $categoryImages->get($category->id),
                'products_count' => (int) $categoryCounts->get($category->id, 0),
            ])
            ->values();
    }

    private function publishedQuery(): Builder
    {
        return $this->applyPublishedScope(BusinessShowcaseProduct::query());
    }

    private function applyPublishedScope(Builder $query): Builder
    {
        return $query
            ->where('status', 'published')
            ->where(function (Builder $query): void {
                $query->whereNull('published_at')->orWhere('published_at', '<=', now());
            });
    }

    private function whatsappUrl(BusinessShowcaseProduct $product): ?string
    {
        $number = site_settings('site_settings.whatsapp_number', null, null, true);
        $number = preg_replace('/\D+/', '', (string) $number);

        if ($number === '') {
            return null;
        }

        $template = config(
            'business-showcase.whatsapp_message',
            'Hello, I would like to know more about {product_name}.'
        );
        $message = str_replace(
            ['{product_name}', '{product_url}'],
            [$product->name, url("/products/{$product->slug}")],
            $template
        );

        return "https://wa.me/{$number}?text=".rawurlencode($message);
    }

    private function setCurrency(Collection $products): void
    {
        $currency = $this->currencies->defaultCode();
        $products->each(fn (BusinessShowcaseProduct $product) => $product->setAttribute('currency', $currency));
    }
}
