<?php

namespace App\Services\Discounts;

use App\Services\Discounts\Data\DiscountEligibility;

final class ItemEligibilityEvaluator
{
    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    public function eligibleItems(array $items, DiscountEligibility $eligibility): array
    {
        $productIds = array_fill_keys($eligibility->productIds, true);
        $categoryIds = array_fill_keys($eligibility->categoryIds, true);
        $collectionProductIds = array_fill_keys($eligibility->collectionProductIds, true);
        $excludedProductIds = array_fill_keys($eligibility->excludedProductIds, true);
        $excludedCategoryIds = array_fill_keys($eligibility->excludedCategoryIds, true);

        return array_values(array_filter(
            $items,
            fn (array $item): bool => $this->itemIsEligible(
                $item,
                $eligibility,
                $productIds,
                $categoryIds,
                $collectionProductIds,
                $excludedProductIds,
                $excludedCategoryIds,
            ),
        ));
    }

    /**
     * @param  array<string, mixed>  $item
     * @param  array<int|string, true>  $productIds
     * @param  array<int|string, true>  $categoryIds
     * @param  array<int|string, true>  $collectionProductIds
     * @param  array<int|string, true>  $excludedProductIds
     * @param  array<int|string, true>  $excludedCategoryIds
     */
    private function itemIsEligible(
        array $item,
        DiscountEligibility $eligibility,
        array $productIds,
        array $categoryIds,
        array $collectionProductIds,
        array $excludedProductIds,
        array $excludedCategoryIds,
    ): bool {
        $productId = $item['product_id'] ?? null;
        $itemCategoryIds = $item['category_ids'] ?? [];

        if (isset($excludedProductIds[$productId]) || $this->containsAny($itemCategoryIds, $excludedCategoryIds)) {
            return false;
        }

        if ($eligibility->scope === 'products' && ! isset($productIds[$productId])) {
            return false;
        }

        if ($eligibility->scope === 'categories' && ! $this->containsAny($itemCategoryIds, $categoryIds)) {
            return false;
        }

        if ($eligibility->scope === 'collections' && ! isset($collectionProductIds[$productId])) {
            return false;
        }

        if (! $eligibility->allowSaleItems && ($item['is_sale'] ?? false)) {
            return false;
        }

        if ($eligibility->itemAllowedKey !== null && ($item[$eligibility->itemAllowedKey] ?? true) === false) {
            return false;
        }

        return $eligibility->allowOfferItems || empty($item['offer_id']);
    }

    /**
     * @param  array<int|string>  $values
     * @param  array<int|string, true>  $lookup
     */
    private function containsAny(array $values, array $lookup): bool
    {
        foreach ($values as $value) {
            if (isset($lookup[$value])) {
                return true;
            }
        }

        return false;
    }
}
