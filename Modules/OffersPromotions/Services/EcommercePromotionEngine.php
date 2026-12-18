<?php

namespace Modules\OffersPromotions\Services;

use App\Models\Customer;
use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountEligibility;
use App\Services\Discounts\DiscountEngine;
use App\Services\Discounts\ItemEligibilityEvaluator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Schema;
use Modules\Ecommerce\Services\EcommerceCollectionService;
use Modules\OffersPromotions\Models\Offer;

class EcommercePromotionEngine
{
    private array $collectionMatches = [];

    public function __construct(
        private readonly DiscountEngine $discounts,
        private readonly ItemEligibilityEvaluator $items,
        private readonly OfferEligibilityService $offerEligibility,
        private readonly OfferBenefitRegistry $benefits,
        private readonly EcommerceCollectionService $collections,
        private readonly ItemRewardCalculator $itemRewards,
    ) {}

    /**
     * Resolve one automatic promotion. Lowest priority number wins, then the oldest id.
     *
     * @param  array<int, array<string, mixed>>  $items
     */
    public function calculate(
        array $items,
        ?Customer $customer,
        string $currency,
        ?string $paymentMethod = null,
    ): ?array
    {
        if ($items === [] || ! Schema::hasTable('offers')) {
            return null;
        }

        $productIds = collect($items)->pluck('product_id')->filter()->map(fn ($id): int => (int) $id)
            ->unique()->values()->all();
        $categoryIds = collect($items)->flatMap(fn (array $item): array => $item['category_ids'] ?? [])
            ->filter()->map(fn ($id): int => (int) $id)->unique()->values()->all();

        foreach ($this->activePromotions($productIds, $categoryIds, $customer?->id) as $promotion) {
            $targets = $this->targetIds($promotion);
            if (! $this->offerEligibility->customerEligible($promotion, $customer, $targets)) {
                continue;
            }
            if (! $this->offerEligibility->checkoutEligible($promotion, $paymentMethod)) {
                continue;
            }

            $eligibleItems = $this->items->eligibleItems($items, new DiscountEligibility(
                scope: $promotion->product_scope,
                productIds: $targets['product_ids'],
                categoryIds: $targets['category_ids'],
                collectionProductIds: $promotion->product_scope === 'collections'
                    ? $this->collectionProductIds($targets['collection_ids'], $productIds)
                    : [],
                excludedProductIds: $targets['excluded_product_ids'],
                allowSaleItems: true,
                allowOfferItems: true,
            ));
            if ($this->benefits->family($promotion->benefit_type) === 'item_reward'
                && data_get($promotion->settings, 'reward_scope') === 'specific_products') {
                $rewardProductIds = collect(data_get($promotion->settings, 'reward_product_ids', []))
                    ->map(fn ($id): int => (int) $id)->flip();
                $eligibleItems = array_values(array_filter(
                    $eligibleItems,
                    fn (array $item): bool => ! $rewardProductIds->has((int) ($item['product_id'] ?? 0)),
                ));
            }
            if ($eligibleItems === []) {
                continue;
            }

            $context = new DiscountContext($eligibleItems, $currency);
            if ($context->subtotalInMinorUnits() < (int) round((float) $promotion->minimum_purchase * 100)) {
                continue;
            }
            $eligibleQuantity = (int) collect($eligibleItems)
                ->sum(fn (array $item): int => max(0, (int) ($item['quantity'] ?? 0)));
            if ($promotion->benefit_type === 'quantity_discount'
                && $eligibleQuantity < (int) data_get($promotion->settings, 'minimum_quantity')) {
                continue;
            }

            $matchedTier = $promotion->benefit_type === 'tiered_discount'
                ? collect(data_get($promotion->settings, 'tiers', []))
                    ->filter(fn (array $tier): bool => (int) ($tier['minimum_quantity'] ?? 0) <= $eligibleQuantity)
                    ->sortByDesc(fn (array $tier): int => (int) $tier['minimum_quantity'])
                    ->first()
                : null;
            if ($promotion->benefit_type === 'tiered_discount' && ! $matchedTier) {
                continue;
            }

            if ($this->benefits->family($promotion->benefit_type) === 'item_reward') {
                $reward = $this->itemRewards->calculate($promotion, $items, $eligibleItems);
                if (! $reward) {
                    continue;
                }

                return [
                    'id' => $promotion->id,
                    'name' => $promotion->name,
                    'benefit_type' => $promotion->benefit_type,
                    'discount_type' => data_get($promotion->settings, 'reward_discount_type'),
                    'value' => data_get($promotion->settings, 'reward_discount_value'),
                    'minimum_purchase' => $promotion->minimum_purchase,
                    'minimum_quantity' => (int) data_get($promotion->settings, 'buy_quantity'),
                    'maximum_discount' => null,
                    'allow_coupons' => (bool) $promotion->allow_coupons,
                    ...$reward,
                ];
            }

            if ($promotion->benefit_type === 'free_shipping') {
                $result = $this->discounts->calculate(
                    $context,
                    new DiscountBenefit(type: 'free_shipping'),
                )->toArray();
                if (data_get($promotion->settings, 'shipping_benefit') === 'capped') {
                    $result['shipping_discount'] = min(
                        $result['shipping_discount'],
                        (float) data_get($promotion->settings, 'maximum_shipping_discount', 0),
                    );
                }
                if ($result['shipping_discount'] <= 0) {
                    continue;
                }

                return [
                    'id' => $promotion->id,
                    'name' => $promotion->name,
                    'benefit_type' => $promotion->benefit_type,
                    'discount_type' => 'free_shipping',
                    'value' => $result['shipping_discount'],
                    'minimum_purchase' => $promotion->minimum_purchase,
                    'minimum_quantity' => null,
                    'maximum_discount' => data_get($promotion->settings, 'maximum_shipping_discount'),
                    'allow_coupons' => (bool) $promotion->allow_coupons,
                    ...$result,
                ];
            }

            if ($promotion->benefit_type === 'cashback') {
                $cashback = data_get($promotion->settings, 'cashback_type') === 'fixed'
                    ? (float) data_get($promotion->settings, 'cashback_value', 0)
                    : ($context->subtotalInMinorUnits() / 100)
                        * (float) data_get($promotion->settings, 'cashback_value', 0) / 100;
                if (filled(data_get($promotion->settings, 'maximum_cashback'))) {
                    $cashback = min($cashback, (float) data_get($promotion->settings, 'maximum_cashback'));
                }
                $cashback = round(max(0, $cashback), 2);
                if ($cashback <= 0 || ! $customer) {
                    continue;
                }

                return [
                    'id' => $promotion->id,
                    'name' => $promotion->name,
                    'benefit_type' => 'cashback',
                    'discount_type' => 'cashback',
                    'value' => data_get($promotion->settings, 'cashback_value'),
                    'minimum_purchase' => $promotion->minimum_purchase,
                    'minimum_quantity' => null,
                    'maximum_discount' => data_get($promotion->settings, 'maximum_cashback'),
                    'allow_coupons' => true,
                    'discount_total' => 0.0,
                    'shipping_discount' => 0.0,
                    'allocations' => [],
                    'cashback_amount' => $cashback,
                ];
            }

            $discountValue = $matchedTier
                ? (float) $matchedTier['value']
                : (float) $promotion->discount_value;

            $result = $this->discounts->calculate($context, new DiscountBenefit(
                type: (string) $promotion->discount_type,
                value: $discountValue,
                maximumDiscount: $promotion->maximum_discount !== null
                    ? (float) $promotion->maximum_discount
                    : null,
            ));
            if (! $result->hasBenefit()) {
                continue;
            }

            return [
                'id' => $promotion->id,
                'name' => $promotion->name,
                'benefit_type' => $promotion->benefit_type,
                'discount_type' => $promotion->discount_type,
                'value' => $discountValue,
                'minimum_purchase' => $promotion->minimum_purchase,
                'minimum_quantity' => $promotion->benefit_type === 'quantity_discount'
                    ? (int) data_get($promotion->settings, 'minimum_quantity')
                    : null,
                'matched_tier' => $matchedTier,
                'maximum_discount' => $promotion->maximum_discount,
                'allow_coupons' => (bool) $promotion->allow_coupons,
                ...$result->toArray(),
            ];
        }

        return null;
    }

    private function activePromotions(array $productIds, array $categoryIds, ?int $customerId): Collection
    {
        return Offer::query()
            ->select([
                'id', 'name', 'benefit_type', 'status', 'discount_type', 'discount_value',
                'minimum_purchase', 'maximum_discount', 'starts_at', 'ends_at', 'priority',
                'allow_coupons', 'product_scope', 'customer_scope', 'eligibility_rules', 'participation_required',
                'settings',
            ])
            ->with(['targets' => function ($query) use ($productIds, $categoryIds, $customerId): void {
                $query->select('id', 'offer_id', 'scope', 'target_type', 'target_id', 'is_exclusion')
                    ->where(function ($query) use ($productIds, $categoryIds, $customerId): void {
                        $query->where(fn ($query) => $query->where('scope', 'product')
                            ->where('target_type', 'product')->whereIn('target_id', $productIds))
                            ->orWhere(fn ($query) => $query->where('scope', 'product')
                                ->where('target_type', 'category')->whereIn('target_id', $categoryIds))
                            ->orWhere(fn ($query) => $query->where('scope', 'product')
                                ->where('target_type', 'collection'))
                            ->orWhere(fn ($query) => $query->where('scope', 'customer')
                                ->where('target_type', 'audience'))
                            ->when($customerId, fn ($query, int $id) => $query->orWhere(fn ($query) => $query
                                ->where('scope', 'customer')->where('target_type', 'customer')->where('target_id', $id)));
                    });
            }, 'items' => function ($query) use ($productIds): void {
                $query->select('id', 'offer_id', 'product_id', 'status')
                    ->where('status', 'approved')
                    ->whereIn('product_id', $productIds);
            }])
            ->whereIn('benefit_type', array_merge(
                $this->benefits->checkoutKeys('cart_discount'),
                $this->benefits->checkoutKeys('item_reward'),
                $this->benefits->checkoutKeys('shipping'),
                $this->benefits->checkoutKeys('post_order'),
            ))
            ->where('status', 'active')
            ->where('starts_at', '<=', now())
            ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->where(function ($query) use ($productIds): void {
                $query->where('participation_required', false)
                    ->orWhereHas('items', fn ($query) => $query
                        ->where('status', 'approved')
                        ->whereIn('product_id', $productIds));
            })
            ->where(function ($query) use ($productIds, $categoryIds): void {
                $query->whereIn('product_scope', ['all', 'collections'])
                    ->orWhere(fn ($query) => $query->where('product_scope', 'products')
                        ->where(fn ($query) => $query
                            ->where(fn ($query) => $query->where('participation_required', true)
                                ->whereHas('items', fn ($query) => $query->where('status', 'approved')
                                    ->whereIn('product_id', $productIds)))
                            ->orWhere(fn ($query) => $query->where('participation_required', false)
                                ->whereHas('targets', fn ($query) => $query->where('scope', 'product')
                                    ->where('target_type', 'product')->where('is_exclusion', false)
                                    ->whereIn('target_id', $productIds)))))
                    ->orWhere(fn ($query) => $query->where('product_scope', 'categories')
                        ->whereHas('targets', fn ($query) => $query->where('scope', 'product')
                            ->where('target_type', 'category')->where('is_exclusion', false)
                            ->whereIn('target_id', $categoryIds)));
            })
            ->orderBy('priority')
            ->orderBy('id')
            ->get();
    }

    private function targetIds(Offer $promotion): array
    {
        $ids = fn (string $scope, string $type, bool $excluded = false): array => $promotion->targets
            ->where('scope', $scope)->where('target_type', $type)->where('is_exclusion', $excluded)
            ->pluck('target_id')->map(fn ($id): int => (int) $id)->values()->all();

        return [
            'product_ids' => $promotion->product_scope === 'products' && $promotion->participation_required
                ? $promotion->items->pluck('product_id')->map(fn ($id): int => (int) $id)->unique()->values()->all()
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
        $key = implode(',', $collectionIds).':'.implode(',', $productIds);

        return $this->collectionMatches[$key] ??= $this->collections->matchingProductIds($collectionIds, $productIds);
    }
}
