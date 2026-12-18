<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;
use Modules\Ecommerce\Services\EcommerceCollectionService;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;

class OfferItemService
{
    public function __construct(
        private readonly EcommerceCollectionService $collections,
        private readonly OfferPricingService $pricing,
    ) {}

    public function paginate(Offer $offer, array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        $query = $offer->items()
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->when(filled($filters['seller_id'] ?? null), fn ($query) => $query->where('seller_id', $filters['seller_id']))
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->whereHas('product', fn ($query) => $query->where(fn ($query) => $query
                    ->where('title', 'like', $search.'%')
                    ->orWhere('sku', 'like', $search.'%')))
                ->orWhereHas('variant', fn ($query) => $query->where('sku', 'like', $search.'%'))))
            ->with([
                'product:id,title,sku,regular_price,sale_price,stock,manage_stock,allow_backorders,status,thumbnail_media_id',
                'product.thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path,visibility',
                'variant:id,product_id,sku,regular_price,sale_price,stock,is_active',
            ]);

        if (Schema::hasTable('sellers')) {
            $query->addSelect([
                'seller_name' => DB::table('sellers')
                    ->select('display_name')
                    ->whereColumn('sellers.id', 'offer_items.seller_id')
                    ->limit(1),
            ]);
        }

        $query->addSelect([
            'used_quantity' => DB::table('offer_item_usages')
                ->selectRaw('COALESCE(SUM(quantity), 0)')
                ->whereColumn('offer_item_usages.offer_item_id', 'offer_items.id')
                ->whereNull('released_at'),
        ]);

        return $query->orderBy('id')
            ->cursorPaginate(min(100, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function save(
        Offer $offer,
        array $data,
        ?int $actorId = null,
        ?int $sellerId = null,
        ?string $statusOverride = null,
    ): OfferItem {
        return DB::transaction(function () use ($offer, $data, $actorId, $sellerId, $statusOverride): OfferItem {
            $offer = Offer::query()->lockForUpdate()->findOrFail($offer->id);
            if (! $offer->participation_required) {
                throw ValidationException::withMessages([
                    'offer' => 'Enable product participation for this offer before adding products.',
                ]);
            }

            $product = EcommerceProduct::query()->findOrFail($data['product_id']);
            if ($sellerId !== null && (int) $product->seller_id !== $sellerId) {
                throw ValidationException::withMessages([
                    'product_id' => 'Choose a product owned by your seller account.',
                ]);
            }
            $variant = filled($data['variant_id'] ?? null)
                ? EcommerceProductVariant::query()->where('product_id', $product->id)->findOrFail($data['variant_id'])
                : null;

            if ($product->status !== 'published' || $product->visibility !== 'public'
                || ($variant && ! $variant->is_active)) {
                throw ValidationException::withMessages(['product_id' => 'Choose a published product and active variant.']);
            }
            if (! $variant && $product->variants()->exists()) {
                throw ValidationException::withMessages(['variant_id' => 'Choose a variant for this product.']);
            }
            if (! $this->productMatchesScope($offer, $product->id)) {
                throw ValidationException::withMessages(['product_id' => 'This product is outside the offer product rules.']);
            }
            $this->validateExactBundleCapacity($offer, [$product->id]);

            $source = $variant ?: $product;
            $regularPrice = (float) $source->regular_price;
            $salePrice = $source->sale_price !== null ? (float) $source->sale_price : null;
            $currentPrice = $salePrice !== null && $salePrice < $regularPrice ? $salePrice : $regularPrice;
            if ($currentPrice <= 0) {
                throw ValidationException::withMessages(['product_id' => 'The product must have a positive current price.']);
            }
            if (filled($data['offer_quantity'] ?? null)
                && filled($data['per_customer_limit'] ?? null)
                && (int) $data['per_customer_limit'] > (int) $data['offer_quantity']) {
                throw ValidationException::withMessages([
                    'per_customer_limit' => 'Per-customer quantity cannot exceed total offer quantity.',
                ]);
            }

            $discountPercentage = $offer->pricing_mode === 'discount_range'
                ? (float) ($data['discount_percentage'] ?? 0)
                : null;
            $offerPrice = $this->pricing->entryPrice($offer, $currentPrice, $data);

            $existing = $offer->items()
                ->where('product_id', $product->id)
                ->where('variant_key', $variant?->id ?? 0)
                ->first();
            if ($existing && filled($data['offer_quantity'] ?? null)) {
                $used = (int) DB::table('offer_item_usages')
                    ->where('offer_item_id', $existing->id)
                    ->whereNull('released_at')
                    ->sum('quantity');
                if ((int) $data['offer_quantity'] < $used) {
                    throw ValidationException::withMessages([
                        'offer_quantity' => 'Offer quantity cannot be below units already ordered.',
                    ]);
                }
            }
            if ($existing && filled($data['per_customer_limit'] ?? null)) {
                $highestCustomerUsage = (int) DB::query()
                    ->fromSub(
                        DB::table('offer_item_usages as usages')
                            ->join('ecommerce_order_items as order_items', 'order_items.id', '=', 'usages.order_item_id')
                            ->join('ecommerce_orders as orders', 'orders.id', '=', 'order_items.order_id')
                            ->where('usages.offer_item_id', $existing->id)
                            ->whereNotNull('orders.customer_id')
                            ->whereNull('usages.released_at')
                            ->selectRaw('orders.customer_id, SUM(usages.quantity) as used_quantity')
                            ->groupBy('orders.customer_id'),
                        'customer_usage',
                    )
                    ->max('used_quantity');
                if ((int) $data['per_customer_limit'] < $highestCustomerUsage) {
                    throw ValidationException::withMessages([
                        'per_customer_limit' => 'Per-customer quantity cannot be below units already ordered by a customer.',
                    ]);
                }
            }

            $requiresApproval = $sellerId !== null && $offer->approval_required;
            $nextStatus = $statusOverride ?? ($existing?->status === 'paused'
                ? 'paused'
                : ($requiresApproval ? 'pending' : 'approved'));

            return $offer->items()->updateOrCreate(
                ['product_id' => $product->id, 'variant_key' => $variant?->id ?? 0],
                [
                    'variant_id' => $variant?->id,
                    'seller_id' => $product->seller_id,
                    'status' => $nextStatus,
                    'rejection_reason' => null,
                    'offer_price' => in_array($offer->pricing_mode, ['price_range', 'discount_range'], true) ? $offerPrice : null,
                    'discount_percentage' => $discountPercentage,
                    'offer_quantity' => $data['offer_quantity'] ?? null,
                    'per_customer_limit' => $data['per_customer_limit'] ?? null,
                    'submitted_by' => $existing?->submitted_by ?? $actorId,
                    'approved_by' => $nextStatus === 'pending' ? null : ($existing?->approved_by ?? $actorId),
                    'approved_at' => $nextStatus === 'pending' ? null : ($existing?->approved_at ?? now()),
                ],
            );
        });
    }

    public function productOptions(Offer $offer, array $productIds): array
    {
        $ids = collect($productIds)->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $products = EcommerceProduct::query()
            ->whereKey($ids)
            ->select([
                'id', 'title', 'sku', 'regular_price', 'sale_price', 'stock',
                'manage_stock', 'allow_backorders', 'status', 'visibility', 'thumbnail_media_id',
            ])
            ->with([
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path,visibility',
                'variants' => fn ($query) => $query
                    ->select(['id', 'product_id', 'combination', 'sku', 'regular_price', 'sale_price', 'stock', 'is_active'])
                    ->where('is_active', true),
            ])
            ->get()
            ->keyBy('id');
        $existingVariants = $offer->items()->whereIn('product_id', $ids)
            ->get(['product_id', 'variant_key'])->groupBy('product_id');

        return collect($ids)->map(function (int $id) use ($products, $existingVariants): ?array {
            $product = $products->get($id);
            if (! $product) {
                return null;
            }

            return [
                'id' => $product->id,
                'title' => $product->title,
                'sku' => $product->sku,
                'thumbnail' => $product->thumbnailMedia?->thumb_url ?: $product->thumbnailMedia?->url,
                'regular_price' => $product->regular_price,
                'sale_price' => $product->sale_price,
                'stock' => (int) $product->stock,
                'stock_tracked' => (bool) $product->manage_stock,
                'allow_backorders' => (bool) $product->allow_backorders,
                'available' => $product->status === 'published' && $product->visibility === 'public',
                'existing_variant_keys' => $existingVariants->get($id, collect())
                    ->pluck('variant_key')->map(fn ($key): int => (int) $key)->all(),
                'variants' => $product->variants->map(fn ($variant): array => [
                    'id' => $variant->id,
                    'combination' => $variant->combination,
                    'sku' => $variant->sku,
                    'regular_price' => $variant->regular_price,
                    'sale_price' => $variant->sale_price,
                    'stock' => (int) $variant->stock,
                    'stock_tracked' => (bool) $product->manage_stock,
                    'allow_backorders' => (bool) $product->allow_backorders,
                ])->all(),
            ];
        })->filter()->values()->all();
    }

    public function saveMany(Offer $offer, array $items, ?int $actorId = null): int
    {
        return DB::transaction(function () use ($offer, $items, $actorId): int {
            $offer = Offer::query()->lockForUpdate()->findOrFail($offer->id);
            if (! $offer->participation_required) {
                throw ValidationException::withMessages([
                    'items' => 'Enable individual product setup before adding products.',
                ]);
            }

            $productIds = collect($items)->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->all();
            $variantIds = collect($items)->pluck('variant_id')->filter()->map(fn ($id): int => (int) $id)->unique()->all();
            $products = EcommerceProduct::query()->whereKey($productIds)
                ->select(['id', 'seller_id', 'status', 'visibility', 'regular_price', 'sale_price'])
                ->withExists('variants')->get()->keyBy('id');
            $variants = EcommerceProductVariant::query()->whereKey($variantIds)
                ->get(['id', 'product_id', 'is_active', 'regular_price', 'sale_price'])->keyBy('id');
            $eligibleIds = $this->eligibleProductIds($offer, $productIds);
            $this->validateExactBundleCapacity($offer, $productIds);
            $existing = $offer->items()->whereIn('product_id', $productIds)
                ->get(['product_id', 'variant_key'])
                ->mapWithKeys(fn (OfferItem $item): array => ["{$item->product_id}:{$item->variant_key}" => true]);
            $rows = [];
            $seen = [];
            $now = now();

            foreach ($items as $index => $input) {
                $productId = (int) $input['product_id'];
                $variantId = (int) ($input['variant_id'] ?? 0);
                $key = "{$productId}:{$variantId}";
                $product = $products->get($productId);
                $variant = $variantId ? $variants->get($variantId) : null;
                if (isset($seen[$key]) || $existing->has($key)) {
                    throw ValidationException::withMessages(["items.{$index}.product_id" => 'This product is already in the offer. Use Edit to change it.']);
                }
                $seen[$key] = true;
                if (! $product || $product->status !== 'published' || $product->visibility !== 'public'
                    || ! in_array($productId, $eligibleIds, true)) {
                    throw ValidationException::withMessages(["items.{$index}.product_id" => 'Choose a published product within the offer scope.']);
                }
                if (($variantId && (! $variant || (int) $variant->product_id !== $productId || ! $variant->is_active))
                    || (! $variantId && $product->variants_exists)) {
                    throw ValidationException::withMessages(["items.{$index}.variant_id" => 'Choose an active variant for this product.']);
                }

                $source = $variant ?: $product;
                $regular = (float) $source->regular_price;
                $sale = $source->sale_price !== null ? (float) $source->sale_price : null;
                $currentPrice = $sale !== null && $sale < $regular ? $sale : $regular;
                if ($currentPrice <= 0) {
                    throw ValidationException::withMessages(["items.{$index}.product_id" => 'The product must have a positive current price.']);
                }
                if (filled($input['offer_quantity'] ?? null)
                    && filled($input['per_customer_limit'] ?? null)
                    && (int) $input['per_customer_limit'] > (int) $input['offer_quantity']) {
                    throw ValidationException::withMessages([
                        "items.{$index}.per_customer_limit" => 'Per-customer quantity cannot exceed total offer quantity.',
                    ]);
                }
                try {
                    $offerPrice = $this->pricing->entryPrice($offer, $currentPrice, $input);
                } catch (ValidationException $exception) {
                    $field = array_key_first($exception->errors());
                    throw ValidationException::withMessages([
                        "items.{$index}.{$field}" => $exception->errors()[$field],
                    ]);
                }

                $rows[] = [
                    'offer_id' => $offer->id,
                    'product_id' => $productId,
                    'seller_id' => $product->seller_id,
                    'variant_id' => $variantId ?: null,
                    'variant_key' => $variantId,
                    'status' => 'approved',
                    'offer_price' => in_array($offer->pricing_mode, ['price_range', 'discount_range'], true) ? $offerPrice : null,
                    'discount_percentage' => $offer->pricing_mode === 'discount_range' ? $input['discount_percentage'] : null,
                    'offer_quantity' => $input['offer_quantity'] ?? null,
                    'per_customer_limit' => $input['per_customer_limit'] ?? null,
                    'submitted_by' => $actorId,
                    'approved_by' => $actorId,
                    'approved_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            DB::table('offer_items')->insert($rows);

            return count($rows);
        });
    }

    public function remove(Offer $offer, OfferItem $item): void
    {
        if ((int) $item->offer_id !== (int) $offer->id) {
            abort(404);
        }

        DB::transaction(function () use ($offer, $item): void {
            $offer = Offer::query()->lockForUpdate()->findOrFail($offer->id);
            $locked = OfferItem::query()->lockForUpdate()->findOrFail($item->id);
            if (DB::table('offer_item_usages')->where('offer_item_id', $locked->id)->exists()) {
                $locked->update(['status' => 'rejected']);
            } else {
                $locked->delete();
            }

            $this->pauseOfferIfIncomplete($offer);
        });
    }

    public function updateManyStatus(
        Offer $offer,
        array $itemIds,
        string $action,
        ?int $actorId = null,
        ?string $rejectionReason = null,
    ): array {
        return DB::transaction(function () use ($offer, $itemIds, $action, $actorId, $rejectionReason): array {
            $offer = Offer::query()->lockForUpdate()->findOrFail($offer->id);
            $ids = collect($itemIds)->map(fn ($id): int => (int) $id)->unique()->values();
            $items = OfferItem::query()
                ->where('offer_id', $offer->id)
                ->whereIn('id', $ids)
                ->lockForUpdate()
                ->get(['id', 'product_id', 'variant_id', 'status']);

            if ($items->count() !== $ids->count()) {
                throw ValidationException::withMessages([
                    'item_ids' => 'One or more selected products no longer belong to this offer.',
                ]);
            }

            $sourceStatus = match ($action) {
                'approve', 'reject' => 'pending',
                'pause' => 'approved',
                'resume' => 'paused',
            };
            $eligibleItems = $items->where('status', $sourceStatus);
            $eligibleItemIds = $eligibleItems->pluck('id');

            if (in_array($action, ['approve', 'resume'], true) && $eligibleItems->isNotEmpty()) {
                $productIds = $eligibleItems->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->values()->all();
                $eligibleIds = $this->eligibleProductIds($offer, $productIds);
                $availableProductIds = EcommerceProduct::query()
                    ->whereKey($productIds)
                    ->where('status', 'published')
                    ->where('visibility', 'public')
                    ->pluck('id')->map(fn ($id): int => (int) $id)->all();
                $variantIds = $eligibleItems->pluck('variant_id')->filter()->map(fn ($id): int => (int) $id)->unique()->values();
                $activeVariantIds = EcommerceProductVariant::query()
                    ->whereKey($variantIds->all())
                    ->where('is_active', true)
                    ->pluck('id')->map(fn ($id): int => (int) $id)->all();

                if (array_diff($productIds, $eligibleIds)
                    || array_diff($productIds, $availableProductIds)
                    || array_diff($variantIds->all(), $activeVariantIds)) {
                    throw ValidationException::withMessages([
                        'item_ids' => 'One or more selected products are no longer active or within the offer rules.',
                    ]);
                }
                $this->validateExactBundleCapacity($offer, $productIds);
            }

            $updates = match ($action) {
                'approve', 'resume' => [
                    'status' => 'approved',
                    'rejection_reason' => null,
                    'approved_by' => $actorId,
                    'approved_at' => now(),
                ],
                'pause' => ['status' => 'paused'],
                'reject' => [
                    'status' => 'rejected',
                    'rejection_reason' => trim((string) $rejectionReason),
                    'approved_by' => null,
                    'approved_at' => null,
                ],
            };
            $updated = $eligibleItemIds->isEmpty()
                ? 0
                : OfferItem::query()
                    ->where('offer_id', $offer->id)
                    ->whereIn('id', $eligibleItemIds)
                    ->update($updates);

            if (in_array($action, ['pause', 'reject'], true) && $updated > 0) {
                $this->pauseOfferIfIncomplete($offer);
            }

            return [
                'selected' => $ids->count(),
                'updated' => $updated,
                'skipped' => $ids->count() - $updated,
            ];
        });
    }

    public function removeMany(Offer $offer, array $itemIds): int
    {
        return DB::transaction(function () use ($offer, $itemIds): int {
            $offer = Offer::query()->lockForUpdate()->findOrFail($offer->id);
            $ids = collect($itemIds)->map(fn ($id): int => (int) $id)->unique()->values();
            $items = OfferItem::query()
                ->where('offer_id', $offer->id)
                ->whereIn('id', $ids)
                ->lockForUpdate()
                ->get(['id']);

            if ($items->count() !== $ids->count()) {
                throw ValidationException::withMessages([
                    'item_ids' => 'One or more selected products no longer belong to this offer.',
                ]);
            }

            $usedIds = DB::table('offer_item_usages')
                ->whereIn('offer_item_id', $ids)
                ->distinct()
                ->pluck('offer_item_id');
            if ($usedIds->isNotEmpty()) {
                OfferItem::query()->whereIn('id', $usedIds)->update(['status' => 'rejected']);
            }
            OfferItem::query()->whereIn('id', $ids->diff($usedIds))->delete();
            $this->pauseOfferIfIncomplete($offer);

            return $ids->count();
        });
    }

    public function review(
        Offer $offer,
        OfferItem $item,
        string $status,
        ?int $actorId = null,
        ?string $rejectionReason = null,
    ): OfferItem {
        if ((int) $item->offer_id !== (int) $offer->id) {
            abort(404);
        }

        if ($status === 'approved') {
            return $this->save($offer, [
                'product_id' => $item->product_id,
                'variant_id' => $item->variant_id,
                'offer_price' => $item->offer_price,
                'discount_percentage' => $item->discount_percentage,
                'offer_quantity' => $item->offer_quantity,
                'per_customer_limit' => $item->per_customer_limit,
            ], $actorId, null, 'approved');
        }

        return DB::transaction(function () use ($offer, $item, $status, $rejectionReason): OfferItem {
            Offer::query()->lockForUpdate()->findOrFail($offer->id);
            $locked = OfferItem::query()->lockForUpdate()->findOrFail($item->id);
            abort_unless((int) $locked->offer_id === (int) $offer->id, 404);
            $locked->update($status === 'paused'
                ? ['status' => 'paused']
                : [
                    'status' => 'rejected',
                    'rejection_reason' => trim((string) $rejectionReason),
                    'approved_by' => null,
                    'approved_at' => null,
                ]);

            $this->pauseOfferIfIncomplete($offer);

            return $locked->refresh();
        });
    }

    private function pauseOfferIfIncomplete(Offer $offer): void
    {
        if (! $offer->participation_required || $offer->seller_participation || $offer->status !== 'active') {
            return;
        }

        $approved = $offer->items()->where('status', 'approved');
        $exactBundlePrice = $offer->benefit_type === 'bundle_price'
            && filled(data_get($offer->settings, 'bundle_price'));
        $incomplete = $exactBundlePrice
            ? (clone $approved)->distinct()->count('product_id') !== (int) data_get($offer->settings, 'minimum_products')
            : ! $approved->exists();

        if ($incomplete) {
            $offer->update(['status' => 'paused']);
        }
    }

    private function productMatchesScope(Offer $offer, int $productId): bool
    {
        return in_array($productId, $this->eligibleProductIds($offer, [$productId]), true);
    }

    private function validateExactBundleCapacity(Offer $offer, array $productIds): void
    {
        if ($offer->benefit_type !== 'bundle_price' || ! filled(data_get($offer->settings, 'bundle_price'))) {
            return;
        }

        $existingIds = $offer->items()->where('status', 'approved')->distinct()->pluck('product_id')->all();
        if (count(array_unique([...$existingIds, ...$productIds])) > (int) data_get($offer->settings, 'minimum_products')) {
            throw ValidationException::withMessages([
                'items' => 'This bundle already has its required number of products. Remove one before adding another.',
            ]);
        }
    }

    private function eligibleProductIds(Offer $offer, array $productIds): array
    {
        $targets = $offer->targets()->where('scope', 'product')
            ->get(['target_type', 'target_id', 'is_exclusion']);
        $excluded = $targets->where('target_type', 'product')->where('is_exclusion', true)
            ->pluck('target_id')->map(fn ($id): int => (int) $id)->all();

        $matched = match ($offer->product_scope) {
            'all' => $productIds,
            'products' => $offer->participation_required
                ? $productIds
                : $targets->where('target_type', 'product')->where('is_exclusion', false)
                    ->pluck('target_id')->map(fn ($id): int => (int) $id)->all(),
            'categories' => DB::table('ecommerce_product_categories')
                ->whereIn('product_id', $productIds)
                ->whereIn('category_id', $targets->where('target_type', 'category')->pluck('target_id'))
                ->distinct()->pluck('product_id')->map(fn ($id): int => (int) $id)->all(),
            'collections' => $this->collections->matchingProductIds(
                $targets->where('target_type', 'collection')->pluck('target_id')->map(fn ($id): int => (int) $id)->all(),
                $productIds,
            ),
            default => [],
        };

        return array_values(array_intersect(array_diff($matched, $excluded), $productIds));
    }
}
