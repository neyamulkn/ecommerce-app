<?php

namespace Modules\OffersPromotions\Services;

use App\Models\Customer;
use App\Services\CurrencyService;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountEligibility;
use App\Services\Discounts\DiscountEngine;
use App\Services\Discounts\ItemEligibilityEvaluator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;
use Modules\Ecommerce\Services\EcommerceCollectionService;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;

class EcommerceOfferEngine
{
    private array $offers = [];

    private array $collectionMatches = [];

    private array $contextProductIds = [];

    private array $contextCategoryIds = [];

    private ?int $contextCustomerId = null;

    private array $usage = [];

    private array $itemUsage = [];

    private ?bool $isAvailable = null;

    public function __construct(
        private readonly OfferBenefitRegistry $benefits,
        private readonly DiscountEngine $discounts,
        private readonly ItemEligibilityEvaluator $eligibility,
        private readonly OfferEligibilityService $offerEligibility,
        private readonly EcommerceCollectionService $collections,
        private readonly CurrencyService $currencies,
        private readonly OfferPricingService $pricing,
    ) {}

    public function productExtensions(
        Collection $products,
        ?Customer $customer = null,
        bool $includeDetails = false,
    ): array {
        if (! $this->available() || $products->isEmpty()) {
            return [];
        }

        $currency = $this->currencies->defaultCode();
        $this->contextCustomerId = $customer?->id;
        $this->contextProductIds = $products->pluck('id')->map(fn ($id): int => (int) $id)->all();
        $categoryIds = $this->categoryIds($products);
        $this->contextCategoryIds = collect($categoryIds)->flatten()->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $extensions = [];

        foreach ($products as $product) {
            $standardPrice = $this->standardPrice($product);
            $resolved = $this->resolve([[
                'id' => $product->id,
                'product_id' => $product->id,
                'variant_id' => null,
                'category_ids' => $categoryIds[$product->id] ?? [],
                'quantity' => 1,
                'line_total' => $standardPrice,
                'current_total' => $standardPrice,
            ]], $customer, $currency, false);

            if (isset($resolved[$product->id])) {
                $extensions[$product->id] = ['offer' => $resolved[$product->id]['offer']];
            }

            if (! $includeDetails || ! $product->relationLoaded('variants')) {
                continue;
            }

            foreach ($product->variants as $variant) {
                $variantPrice = $this->standardPrice($variant);
                $variantResolved = $this->resolve([[
                    'id' => $variant->id,
                    'product_id' => $product->id,
                    'variant_id' => $variant->id,
                    'category_ids' => $categoryIds[$product->id] ?? [],
                    'quantity' => 1,
                    'line_total' => $variantPrice,
                    'current_total' => $variantPrice,
                ]], $customer, $currency, false);

                if (isset($variantResolved[$variant->id])) {
                    $extensions[$product->id]['offer_variants']['variant_'.$variant->id] =
                        $variantResolved[$variant->id]['offer'];
                }
            }
        }

        return $extensions;
    }

    public function quoteExtensions(
        Collection $lines,
        Collection $quotes,
        ?Customer $customer,
        string $currency,
    ): array {
        if (! $this->available() || $lines->isEmpty()) {
            return [];
        }

        $this->contextProductIds = $lines->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $this->contextCustomerId = $customer?->id;
        $categoryIds = $this->categoryIds($lines->pluck('product')->filter()->unique('id')->values());
        $this->contextCategoryIds = collect($categoryIds)->flatten()->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $resolvedLines = $lines->map(function ($line) use ($quotes, $categoryIds): array {
            $quote = $quotes->get((string) $line->id);

            return [
                'id' => $line->id,
                'product_id' => $line->product_id,
                'variant_id' => $line->variant_id,
                'category_ids' => $categoryIds[$line->product_id] ?? [],
                'quantity' => max(1, (int) $line->quantity),
                'line_total' => (float) $quote['standard_price'] * max(1, (int) $line->quantity),
                'current_total' => (float) $quote['unit_price'] * max(1, (int) $line->quantity),
            ];
        })->all();

        return $this->resolve($resolvedLines, $customer, $currency, true);
    }

    public function customerCanUse(Offer $offer, ?Customer $customer): bool
    {
        if ($offer->customer_scope === 'everyone') {
            return true;
        }

        if (! $offer->relationLoaded('targets')) {
            $offer->setRelation(
                'targets',
                $offer->targets()
                    ->where('scope', 'customer')
                    ->get(['id', 'offer_id', 'scope', 'target_type', 'target_id', 'is_exclusion']),
            );
        }

        return $this->customerEligible($offer, $customer);
    }

    public function requiresLogin(Offer $offer, ?Customer $customer): bool
    {
        return ! $customer && (
            filled(data_get($offer->settings, 'per_customer_limit'))
            || ($offer->participation_required
                && $offer->items->contains(fn ($item): bool => $item->per_customer_limit !== null))
        );
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     * @return array<int|string, array<string, mixed>>
     */
    private function resolve(array $lines, ?Customer $customer, string $currency, bool $cartContext): array
    {
        $best = [];
        $productIds = collect($lines)->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $offers = $this->activeOffers($currency);
        if ($cartContext) {
            $offers = $offers->reject(fn (Offer $offer): bool => $this->requiresLogin($offer, $customer));
        }
        $limitedOfferIds = $offers
            ->filter(fn (Offer $offer): bool => filled(data_get($offer->settings, 'offer_quantity'))
                || filled(data_get($offer->settings, 'per_customer_limit')))
            ->modelKeys();
        $usage = $this->usage($customer, $limitedOfferIds);
        $limitedItems = $offers->flatMap(fn (Offer $offer) => $offer->participation_required
            ? $offer->items->filter(fn ($item) => $item->offer_quantity !== null
                || $item->per_customer_limit !== null)
            : []);
        $itemUsage = $this->itemUsage(
            $limitedItems->pluck('id')->map(fn ($id): int => (int) $id)->all(),
            $customer,
            $limitedItems->filter(fn ($item) => $item->per_customer_limit !== null)
                ->pluck('id')->map(fn ($id): int => (int) $id)->all(),
        );

        foreach ($offers as $offer) {
            if (! $this->customerEligible($offer, $customer)) {
                continue;
            }

            $targets = $this->targetIds($offer);
            $collectionProductIds = $offer->product_scope === 'collections'
                ? $this->collectionProductIds($targets['collection_ids'], $productIds)
                : [];
            $eligible = $this->eligibility->eligibleItems($lines, new DiscountEligibility(
                scope: $offer->product_scope,
                productIds: $offer->participation_required
                    ? $offer->items->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->values()->all()
                    : $targets['product_ids'],
                categoryIds: $targets['category_ids'],
                collectionProductIds: $collectionProductIds,
                excludedProductIds: $targets['excluded_product_ids'],
                allowSaleItems: true,
                allowOfferItems: true,
            ));
            $eligible = $this->benefits->handler($offer->benefit_type)->eligibleLines($offer, $eligible, $cartContext);
            $matchedItems = [];
            if ($offer->participation_required) {
                $itemMap = $offer->items->keyBy(fn ($item): string => $item->product_id.':'.$item->variant_key);
                $eligible = array_values(array_filter($eligible, function (array $line) use ($itemMap, &$matchedItems): bool {
                    $item = $itemMap->get($line['product_id'].':'.($line['variant_id'] ?? 0));
                    if (! $item) {
                        return false;
                    }
                    $matchedItems[$line['id']] = $item;

                    return true;
                }));
                $requestedByItem = collect($eligible)
                    ->groupBy(fn (array $line): int => $matchedItems[$line['id']]->id)
                    ->map(fn (Collection $group): int => (int) $group->sum('quantity'));
                $eligible = array_values(array_filter($eligible, function (array $line) use ($matchedItems, $requestedByItem, $itemUsage): bool {
                    $item = $matchedItems[$line['id']];
                    $requested = $requestedByItem[$item->id];
                    $totalAvailable = $item->offer_quantity === null
                        || ($itemUsage['total'][$item->id] ?? 0) + $requested <= $item->offer_quantity;
                    $customerAvailable = $item->per_customer_limit === null
                        || ($itemUsage['customer'][$item->id] ?? 0) + $requested <= $item->per_customer_limit;

                    return $totalAvailable && $customerAvailable;
                }));
            }
            $requestedQuantity = (int) collect($eligible)->sum('quantity');
            if (! $eligible || ! $this->hasCapacity($offer, $customer, $requestedQuantity, $usage)) {
                continue;
            }

            $context = new DiscountContext($eligible, $currency);
            $subtotal = $context->subtotalInMinorUnits();
            if ($subtotal < (int) round((float) $offer->minimum_purchase * 100)) {
                continue;
            }
            if ($offer->pricing_mode === 'automatic') {
                if ($offer->benefit_type !== 'bundle_price' && $offer->discount_type === 'fixed') {
                    $allocations = $this->pricing->fixedItemDiscounts($offer, $eligible);
                    $itemDiscount = array_sum($allocations);
                } else {
                    $result = $this->discounts->calculate(
                        $context,
                        $this->benefits->handler($offer->benefit_type)->benefit($offer, $subtotal),
                    );
                    $allocations = $result->allocations;
                    $itemDiscount = $result->itemDiscount;
                }
            } else {
                $allocations = [];
                foreach ($eligible as $line) {
                    $baseUnit = (float) $line['line_total'] / max(1, (int) $line['quantity']);
                    $price = $this->pricing->runtimePrice($offer, $baseUnit, $matchedItems[$line['id']] ?? null);
                    $allocations[$line['id']] = $price !== null
                        ? (int) round(($baseUnit - $price) * (int) $line['quantity'] * 100)
                        : 0;
                }
                $itemDiscount = array_sum($allocations);
            }
            if ($itemDiscount <= 0) {
                continue;
            }

            foreach ($eligible as $line) {
                $allocation = (int) ($allocations[$line['id']] ?? 0);
                $offerTotal = max(0, (int) round((float) $line['line_total'] * 100) - $allocation) / 100;
                $currentTotal = (float) $line['current_total'];
                if ($offerTotal + 0.0001 >= $currentTotal) {
                    continue;
                }

                $quantity = max(1, (int) $line['quantity']);
                $unitPrice = round($offerTotal / $quantity, 2);
                $appliedDiscount = max(0, round((float) $line['line_total'] - ($unitPrice * $quantity), 2));
                $matchedItem = $matchedItems[$line['id']] ?? null;
                $candidate = [
                    'unit_price' => number_format($unitPrice, 2, '.', ''),
                    'offer_id' => $offer->id,
                    'coupon_allowed' => (bool) $offer->allow_coupons,
                    'pricing_source' => 'offer',
                    'pricing_rule_id' => $offer->id,
                    'offer_discount' => number_format($appliedDiscount, 2, '.', ''),
                    'offer' => [
                        'id' => $offer->id,
                        'item_id' => $matchedItem?->id,
                        'name' => $offer->name,
                        'benefit_type' => $offer->benefit_type,
                        'sale_mode' => $offer->sale_mode,
                        'unit_price' => number_format($unitPrice, 2, '.', ''),
                        'coupon_allowed' => (bool) $offer->allow_coupons,
                        'discount_amount' => number_format($appliedDiscount, 2, '.', ''),
                        'ends_at' => $offer->ends_at?->toIso8601String(),
                        'countdown' => $offer->sale_mode === 'flash'
                            && (bool) data_get($offer->settings, 'show_countdown')
                            && $offer->ends_at !== null,
                        ...$this->capacityDetails($offer, $customer, $matchedItem, $usage, $itemUsage),
                        'display' => [
                            'show_offer_badge' => (bool) data_get($offer->settings, 'show_offer_badge', true),
                            'badge_text' => data_get($offer->settings, 'badge_text'),
                            'show_on_product_card' => (bool) data_get($offer->settings, 'show_on_product_card', true),
                            'show_on_product_details' => (bool) data_get($offer->settings, 'show_on_product_details', true),
                        ],
                    ],
                ];

                if (! isset($best[$line['id']])
                    || (float) $candidate['unit_price'] < (float) $best[$line['id']]['unit_price']) {
                    $best[$line['id']] = $candidate;
                }
            }
        }

        return $best;
    }

    private function activeOffers(string $currency): Collection
    {
        $contextKey = hash('sha256', json_encode([
            $currency,
            $this->contextCustomerId,
            $this->contextProductIds,
            $this->contextCategoryIds,
        ], JSON_THROW_ON_ERROR));

        return $this->offers[$contextKey] ??= Offer::query()
            ->select([
                'id', 'name', 'benefit_type', 'sale_mode', 'status', 'discount_type', 'discount_value',
                'pricing_mode', 'participation_required', 'fixed_offer_price',
                'minimum_offer_price', 'maximum_offer_price',
                'minimum_purchase', 'maximum_discount', 'starts_at', 'ends_at',
                'priority', 'allow_coupons', 'settings', 'product_scope', 'customer_scope',
                'eligibility_rules',
            ])
            ->with(['targets' => function ($query): void {
                $query->select('id', 'offer_id', 'scope', 'target_type', 'target_id', 'is_exclusion')
                    ->where(function ($query): void {
                        $query->where(function ($query): void {
                            $query->where('scope', 'product')
                                ->where('target_type', 'product')
                                ->whereIn('target_id', $this->contextProductIds);
                        })->orWhere(function ($query): void {
                            $query->where('scope', 'product')
                                ->where('target_type', 'category')
                                ->whereIn('target_id', $this->contextCategoryIds);
                        })->orWhere(function ($query): void {
                            $query->where('scope', 'product')
                                ->where('target_type', 'collection');
                        })->orWhere(function ($query): void {
                            $query->where('scope', 'customer')
                                ->where('target_type', 'audience');
                        })->when($this->contextCustomerId, fn ($query, int $customerId) => $query
                            ->orWhere(function ($query) use ($customerId): void {
                                $query->where('scope', 'customer')
                                    ->where('target_type', 'customer')
                                    ->where('target_id', $customerId);
                            }));
                    });
            }, 'items' => function ($query): void {
                $query->select('id', 'offer_id', 'product_id', 'variant_id', 'variant_key', 'offer_price', 'offer_quantity', 'per_customer_limit', 'status')
                    ->where('status', 'approved')
                    ->whereIn('product_id', $this->contextProductIds);
            }])
            ->whereIn('benefit_type', array_merge($this->benefits->checkoutKeys('product_price'), $this->benefits->checkoutKeys('bundle')))
            ->where('status', 'active')
            ->where(fn ($query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->where(function ($query): void {
                $query->where('participation_required', false)
                    ->orWhereHas('items', fn ($query) => $query
                        ->where('status', 'approved')
                        ->whereIn('product_id', $this->contextProductIds));
            })
            ->where(function ($query): void {
                $query->where('product_scope', 'all')
                    ->orWhere('product_scope', 'collections')
                    ->orWhere(function ($query): void {
                        $query->where('product_scope', 'products')
                            ->where(function ($query): void {
                                $query->where('participation_required', true)
                                    ->orWhere(fn ($query) => $query
                                        ->where('participation_required', false)
                                        ->whereHas('targets', fn ($query) => $query
                                            ->where('scope', 'product')
                                            ->where('target_type', 'product')
                                            ->where('is_exclusion', false)
                                            ->whereIn('target_id', $this->contextProductIds)));
                            });
                    })
                    ->orWhere(function ($query): void {
                        $query->where('product_scope', 'categories')
                            ->whereHas('targets', fn ($query) => $query
                                ->where('scope', 'product')
                                ->where('target_type', 'category')
                                ->where('is_exclusion', false)
                                ->whereIn('target_id', $this->contextCategoryIds));
                    });
            })
            ->orderBy('priority')
            ->orderBy('id')
            ->get();
    }

    private function customerEligible(Offer $offer, ?Customer $customer): bool
    {
        return $this->offerEligibility->customerEligible(
            $offer,
            $customer,
            $offer->customer_scope === 'everyone' ? [] : $this->targetIds($offer),
        );
    }

    private function hasCapacity(
        Offer $offer,
        ?Customer $customer,
        int $requestedQuantity,
        array $usage,
    ): bool {
        $totalLimit = data_get($offer->settings, 'offer_quantity');
        $customerLimit = data_get($offer->settings, 'per_customer_limit');
        $orderLimit = data_get($offer->settings, 'per_order_limit');
        if (! $totalLimit && ! $customerLimit && ! $orderLimit) {
            return true;
        }

        return (! $orderLimit || $requestedQuantity <= (int) $orderLimit)
            && (! $totalLimit || ($usage['total'][$offer->id] ?? 0) + $requestedQuantity <= (int) $totalLimit)
            && (! $customerLimit || ($usage['customer'][$offer->id] ?? 0) + $requestedQuantity <= (int) $customerLimit);
    }

    private function capacityDetails(
        Offer $offer,
        ?Customer $customer,
        ?OfferItem $item,
        array $usage,
        array $itemUsage,
    ): array {
        $totalRemaining = [];
        $customerRemaining = [];
        $offerQuantity = data_get($offer->settings, 'offer_quantity');
        $offerCustomerLimit = data_get($offer->settings, 'per_customer_limit');

        if (filled($offerQuantity)) {
            $totalRemaining[] = max(0, (int) $offerQuantity - ($usage['total'][$offer->id] ?? 0));
        }
        if ($item?->offer_quantity !== null) {
            $totalRemaining[] = max(0, $item->offer_quantity - ($itemUsage['total'][$item->id] ?? 0));
        }
        if ($customer && filled($offerCustomerLimit)) {
            $customerRemaining[] = max(
                0,
                (int) $offerCustomerLimit - ($usage['customer'][$offer->id] ?? 0),
            );
        }
        if ($customer && $item?->per_customer_limit !== null) {
            $customerRemaining[] = max(
                0,
                $item->per_customer_limit - ($itemUsage['customer'][$item->id] ?? 0),
            );
        }

        $total = $totalRemaining === [] ? null : min($totalRemaining);
        $perCustomer = $customerRemaining === [] ? null : min($customerRemaining);
        $remaining = collect([$total, $perCustomer])->filter(fn ($value) => $value !== null)->min();
        $perOrder = data_get($offer->settings, 'per_order_limit');

        return [
            'remaining_quantity' => $remaining,
            'total_remaining_quantity' => $total,
            'customer_remaining_quantity' => $perCustomer,
            'max_quantity_per_order' => filled($perOrder) ? (int) $perOrder : null,
        ];
    }

    private function usage(?Customer $customer, array $offerIds): array
    {
        $offerIds = collect($offerIds)
            ->map(fn ($id): int => (int) $id)
            ->filter()
            ->unique()
            ->sort()
            ->values()
            ->all();
        if ($offerIds === []) {
            return ['total' => [], 'customer' => []];
        }
        $cacheKey = ($customer?->id ?? 0).':'.implode(',', $offerIds);

        return $this->usage[$cacheKey] ??= [
            'total' => DB::table('offer_usages')
                ->whereIn('offer_id', $offerIds)
                ->whereNull('released_at')
                ->selectRaw('offer_id, SUM(quantity) as used_quantity')
                ->groupBy('offer_id')
                ->pluck('used_quantity', 'offer_id')
                ->map(fn ($quantity): int => (int) $quantity)
                ->all(),
            'customer' => $customer
                ? DB::table('offer_usages')
                    ->whereIn('offer_id', $offerIds)
                    ->where('customer_id', $customer->id)
                    ->whereNull('released_at')
                    ->selectRaw('offer_id, SUM(quantity) as used_quantity')
                    ->groupBy('offer_id')
                    ->pluck('used_quantity', 'offer_id')
                    ->map(fn ($quantity): int => (int) $quantity)
                    ->all()
                : [],
        ];
    }

    private function itemUsage(array $itemIds, ?Customer $customer, array $customerLimitedItemIds): array
    {
        $itemIds = collect($itemIds)->map(fn ($id): int => (int) $id)->unique()->sort()->values()->all();
        if ($itemIds === []) {
            return ['total' => [], 'customer' => []];
        }
        $key = ($customer?->id ?? 0).':'.implode(',', $itemIds);

        return $this->itemUsage[$key] ??= [
            'total' => DB::table('offer_item_usages')
                ->whereIn('offer_item_id', $itemIds)
                ->whereNull('released_at')
                ->selectRaw('offer_item_id, SUM(quantity) as used_quantity')
                ->groupBy('offer_item_id')
                ->pluck('used_quantity', 'offer_item_id')
                ->map(fn ($quantity): int => (int) $quantity)
                ->all(),
            'customer' => $customer && $customerLimitedItemIds !== []
                ? DB::table('offer_item_usages as usages')
                    ->join('ecommerce_order_items as order_items', 'order_items.id', '=', 'usages.order_item_id')
                    ->join('ecommerce_orders as orders', 'orders.id', '=', 'order_items.order_id')
                    ->whereIn('usages.offer_item_id', $customerLimitedItemIds)
                    ->where('orders.customer_id', $customer->id)
                    ->whereNull('usages.released_at')
                    ->selectRaw('usages.offer_item_id, SUM(usages.quantity) as used_quantity')
                    ->groupBy('usages.offer_item_id')
                    ->pluck('used_quantity', 'usages.offer_item_id')
                    ->map(fn ($quantity): int => (int) $quantity)
                    ->all()
                : [],
        ];
    }

    private function targetIds(Offer $offer): array
    {
        $ids = fn (string $scope, string $type, bool $excluded = false): array => $offer->targets
            ->where('scope', $scope)
            ->where('target_type', $type)
            ->where('is_exclusion', $excluded)
            ->pluck('target_id')
            ->map(fn ($id): int => (int) $id)
            ->values()
            ->all();

        return [
            'product_ids' => $offer->product_scope === 'products' && $offer->participation_required
                ? $offer->items->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->values()->all()
                : $ids('product', 'product'),
            'category_ids' => $ids('product', 'category'),
            'collection_ids' => $ids('product', 'collection'),
            'excluded_product_ids' => $ids('product', 'product', true),
            'customer_ids' => $ids('customer', 'customer'),
            'audience_ids' => $ids('customer', 'audience'),
        ];
    }

    private function collectionProductIds(array $collectionIds, array $productIds): array
    {
        sort($collectionIds);
        $key = implode(',', $collectionIds);
        $matches = $this->collectionMatches[$key] ??= $this->collections
            ->matchingProductIds($collectionIds, $this->contextProductIds ?: $productIds);

        return array_values(array_intersect($matches, $productIds));
    }

    private function standardPrice(EcommerceProduct|EcommerceProductVariant $product): float
    {
        $regular = (float) $product->regular_price;
        $sale = $product->sale_price !== null ? (float) $product->sale_price : null;

        return $sale !== null && $sale >= 0 && $sale < $regular ? $sale : $regular;
    }

    private function available(): bool
    {
        return $this->isAvailable ??= Schema::hasTable('offers')
            && Schema::hasTable('offer_targets')
            && Schema::hasTable('offer_items')
            && Schema::hasTable('offer_item_usages');
    }

    private function categoryIds(Collection $products): array
    {
        $resolved = [];
        $missing = [];

        foreach ($products as $product) {
            if ($product->relationLoaded('categories')) {
                $resolved[$product->id] = $product->categories->modelKeys();
            } else {
                $missing[] = (int) $product->id;
            }
        }

        if ($missing) {
            DB::table('ecommerce_product_categories')
                ->whereIn('product_id', $missing)
                ->get(['product_id', 'category_id'])
                ->groupBy('product_id')
                ->each(function (Collection $rows, int|string $productId) use (&$resolved): void {
                    $resolved[(int) $productId] = $rows
                        ->pluck('category_id')
                        ->map(fn ($id): int => (int) $id)
                        ->all();
                });
        }

        return $resolved;
    }
}
