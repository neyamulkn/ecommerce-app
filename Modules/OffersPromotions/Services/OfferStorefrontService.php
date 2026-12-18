<?php

namespace Modules\OffersPromotions\Services;

use App\Models\Category;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Pagination\Cursor;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceCollectionService;
use Modules\Ecommerce\Services\EcommerceStorefrontService;
use Modules\OffersPromotions\Models\Offer;

class OfferStorefrontService
{
    public function __construct(
        private readonly EcommerceStorefrontService $storefront,
        private readonly EcommerceCollectionService $collections,
    ) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $query = Offer::query()
            ->select([
                'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'description', 'discount_type',
                'discount_value', 'pricing_mode', 'participation_required',
                'fixed_offer_price', 'minimum_offer_price', 'maximum_offer_price',
                'minimum_purchase', 'maximum_discount',
                'starts_at', 'ends_at', 'priority', 'settings',
            ])
            ->where('customer_scope', 'everyone')
            ->where('status', 'active')
            ->where(fn (Builder $query) => $query
                ->whereNull('settings->show_on_offers_page')
                ->orWhere('settings->show_on_offers_page', true))
            ->where(fn (Builder $query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn (Builder $query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->when(filled($filters['benefit_type'] ?? null), fn (Builder $query) => $query->where('benefit_type', $filters['benefit_type']))
            ->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(fn (Builder $query) => $query
                    ->where('name', 'like', $search.'%')
                    ->orWhere('slug', 'like', $search.'%'));
            });

        match ($filters['sort'] ?? 'priority') {
            'ending' => $query->orderByRaw('ends_at is null')->orderBy('ends_at')->orderBy('id'),
            'latest' => $query->orderByDesc('id'),
            default => $query->orderBy('priority')->orderByRaw('ends_at is null')->orderBy('ends_at')->orderBy('id'),
        };

        return $query->paginate(
            perPage: min(24, max(1, (int) ($filters['per_page'] ?? 12))),
            page: max(1, (int) ($filters['page'] ?? 1)),
        );
    }

    public function findAvailable(string $slug): Offer
    {
        return Offer::query()
            ->select([
                'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'description', 'discount_type',
                'discount_value', 'pricing_mode', 'participation_required',
                'fixed_offer_price', 'minimum_offer_price', 'maximum_offer_price',
                'minimum_purchase', 'maximum_discount',
                'starts_at', 'ends_at', 'allow_coupons', 'settings', 'product_scope',
                'customer_scope', 'eligibility_rules',
            ])
            ->where('slug', $slug)
            ->where('status', 'active')
            ->where(fn (Builder $query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn (Builder $query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->firstOrFail();
    }

    public function products(Offer $offer, array $filters, Request $request): LengthAwarePaginator
    {
        $query = $this->storefront->productCardQuery();
        $this->applyTarget($query, $offer);
        $this->applyExclusions($query, $offer);
        $query->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
            $search = trim((string) $filters['search']);
            $query->where(fn (Builder $query) => $query
                ->where('title', 'like', $search.'%')
                ->orWhere('brand', 'like', $search.'%')
                ->orWhere('sku', $search));
        });

        ($filters['sort'] ?? 'latest') === 'name'
            ? $query->orderBy('title')->orderBy('id')
            : $query->orderByDesc('id');

        $paginator = $query->paginate(
            perPage: min(48, max(1, (int) ($filters['per_page'] ?? 24))),
            page: max(1, (int) ($filters['page'] ?? 1)),
        );
        $this->storefront->prepareProductCards(collect($paginator->items()), $request);

        return $paginator;
    }

    public function widgetProducts(Offer $offer, array $filters, Request $request): Collection
    {
        $limit = min(24, max(1, (int) ($filters['limit'] ?? 8)));
        $mode = $filters['mode'] ?? 'eligible';
        $query = $this->storefront->productCardQuery();
        $this->applyTarget($query, $offer);
        $this->applyExclusions($query, $offer);

        if ($mode === 'selected') {
            $query->whereKey($filters['product_ids'] ?? [0]);
        }

        if ($mode === 'random') {
            $products = $this->rotatedProducts($query, $offer, $limit);
        } elseif ($mode === 'category_mix') {
            $candidates = $query->orderByDesc('ecommerce_products.id')
                ->limit(min(120, max(40, $limit * 8)))
                ->get();
            $products = $candidates
                ->unique(fn (EcommerceProduct $product): string => (string) ($product->categories
                    ->sortByDesc(fn (Category $category): bool => (bool) $category->pivot?->is_primary)
                    ->first()?->id ?? "product-{$product->id}"))
                ->take($limit)
                ->values();
        } else {
            $products = $query->orderByDesc('ecommerce_products.id')->limit($limit)->get();
        }

        $this->storefront->prepareProductCards($products, $request);

        return $products;
    }

    public function catalogRecords(Offer $offer, array $filters): CursorPaginator
    {
        $query = EcommerceProduct::query()
            ->select('id', 'title', 'sku', 'regular_price', 'sale_price', 'thumbnail_media_id')
            ->where('status', 'published')
            ->where('visibility', 'public')
            ->with([
                'categories:id,name',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path,visibility',
            ]);
        $this->applyTarget($query, $offer, requireParticipation: false);
        $this->applyExclusions($query, $offer);
        $this->onlyProductsWithAvailableOfferEntries($query, $offer);
        $query->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
            $search = trim((string) $filters['search']);
            $query->where(fn (Builder $query) => $query
                ->where('title', 'like', $search.'%')
                ->orWhere('sku', $search)
                ->when(ctype_digit($search), fn (Builder $query) => $query->orWhereKey((int) $search)));
        });
        $query->when(filled($filters['category_id'] ?? null), fn (Builder $query) => $query->whereHas(
            'categories',
            fn (Builder $query) => $query->whereKey((int) $filters['category_id']),
        ));
        if (! empty($filters['selected_only'])) {
            $query->whereKey($filters['selected_ids'] ?? [0]);
        }

        $paginator = $query->orderBy('ecommerce_products.id')->cursorPaginate(
            perPage: 30,
            cursor: filled($filters['cursor'] ?? null) ? Cursor::fromEncoded($filters['cursor']) : null,
        );
        $paginator->getCollection()->transform(fn (EcommerceProduct $product): array => [
            'id' => $product->id,
            'title' => $product->title,
            'sku' => $product->sku,
            'thumbnail' => $product->thumbnailMedia?->thumb_url ?: $product->thumbnailMedia?->url,
            'category_name' => $product->categories
                ->sortByDesc(fn (Category $category): bool => (bool) $category->pivot?->is_primary)
                ->first()?->name,
            'regular_price' => $product->regular_price,
            'sale_price' => $product->sale_price,
        ]);

        return $paginator;
    }

    private function onlyProductsWithAvailableOfferEntries(Builder $query, Offer $offer): void
    {
        $query->where(function (Builder $query) use ($offer): void {
            $query->whereExists(function ($variants) use ($offer): void {
                $variants->selectRaw('1')
                    ->from('ecommerce_product_variants as available_variants')
                    ->whereColumn('available_variants.product_id', 'ecommerce_products.id')
                    ->where('available_variants.is_active', true)
                    ->whereNotExists(function ($items) use ($offer): void {
                        $items->selectRaw('1')
                            ->from('offer_items')
                            ->where('offer_items.offer_id', $offer->id)
                            ->whereColumn('offer_items.product_id', 'ecommerce_products.id')
                            ->whereColumn('offer_items.variant_key', 'available_variants.id');
                    });
            })->orWhere(function (Builder $simpleProducts) use ($offer): void {
                $simpleProducts
                    ->whereNotExists(function ($variants): void {
                        $variants->selectRaw('1')
                            ->from('ecommerce_product_variants')
                            ->whereColumn('ecommerce_product_variants.product_id', 'ecommerce_products.id');
                    })
                    ->whereNotExists(function ($items) use ($offer): void {
                        $items->selectRaw('1')
                            ->from('offer_items')
                            ->where('offer_items.offer_id', $offer->id)
                            ->whereColumn('offer_items.product_id', 'ecommerce_products.id')
                            ->where('offer_items.variant_key', 0);
                    });
            });
        });
    }

    private function rotatedProducts(Builder $query, Offer $offer, int $limit): Collection
    {
        $maximumId = (clone $query)->reorder()->max('ecommerce_products.id');
        if (! $maximumId) {
            return collect();
        }

        $pivot = (abs(crc32($offer->id.'|'.now()->format('Y-m-d-H'))) % $maximumId) + 1;
        $products = (clone $query)->where('ecommerce_products.id', '>=', $pivot)
            ->orderBy('ecommerce_products.id')->limit($limit)->get();

        if ($products->count() < $limit) {
            $products = $products->concat(
                (clone $query)->where('ecommerce_products.id', '<', $pivot)
                    ->orderBy('ecommerce_products.id')->limit($limit - $products->count())->get(),
            );
        }

        return $products->unique('id')->values();
    }

    private function applyTarget(Builder $query, Offer $offer, bool $requireParticipation = true): void
    {
        if ($requireParticipation && $offer->participation_required) {
            $query->whereExists(fn ($item) => $item
                ->selectRaw('1')
                ->from('offer_items')
                ->where('offer_id', $offer->id)
                ->where('status', 'approved')
                ->whereColumn('product_id', 'ecommerce_products.id'));
        }

        if ($offer->product_scope === 'all') {
            return;
        }

        if ($offer->product_scope === 'products') {
            if ($offer->participation_required) {
                return;
            }

            $query->whereExists(fn ($target) => $target
                ->selectRaw('1')
                ->from('offer_targets')
                ->where('offer_id', $offer->id)
                ->where('scope', 'product')
                ->where('target_type', 'product')
                ->where('is_exclusion', false)
                ->whereColumn('target_id', 'ecommerce_products.id'));

            return;
        }

        if ($offer->product_scope === 'categories') {
            $query->whereHas('categories', fn (Builder $category) => $category
                ->whereExists(fn ($target) => $target
                    ->selectRaw('1')
                    ->from('offer_targets')
                    ->where('offer_id', $offer->id)
                    ->where('scope', 'product')
                    ->where('target_type', 'category')
                    ->where('is_exclusion', false)
                    ->whereColumn('target_id', 'categories.id')));

            return;
        }

        $collectionIds = $offer->targets()
            ->where('scope', 'product')
            ->where('target_type', 'collection')
            ->where('is_exclusion', false)
            ->pluck('target_id');
        $collections = EcommerceCollection::query()->active()->whereKey($collectionIds)->get();
        $manualIds = $collections->where('mode', 'manual')->modelKeys();
        $dynamic = $collections->where('mode', 'dynamic')
            ->unique(fn (EcommerceCollection $collection): string => hash(
                'sha256',
                json_encode($collection->rules ?? [], JSON_THROW_ON_ERROR),
            ));

        $query->where(function (Builder $query) use ($manualIds, $dynamic): void {
            $hasClause = false;
            if ($manualIds) {
                $query->whereExists(fn ($membership) => $membership
                    ->selectRaw('1')
                    ->from('ecommerce_collection_product')
                    ->whereIn('collection_id', $manualIds)
                    ->whereColumn('product_id', 'ecommerce_products.id'));
                $hasClause = true;
            }
            foreach ($dynamic as $collection) {
                $method = $hasClause ? 'orWhere' : 'where';
                $query->{$method}(fn (Builder $dynamicQuery) => $this->collections
                    ->applyDynamicRules($dynamicQuery, $collection->rules ?? []));
                $hasClause = true;
            }
            if (! $hasClause) {
                $query->whereRaw('1 = 0');
            }
        });
    }

    private function applyExclusions(Builder $query, Offer $offer): void
    {
        $query->whereNotExists(fn ($target) => $target
            ->selectRaw('1')
            ->from('offer_targets')
            ->where('offer_id', $offer->id)
            ->where('scope', 'product')
            ->where('target_type', 'product')
            ->where('is_exclusion', true)
            ->whereColumn('target_id', 'ecommerce_products.id'));
    }
}
