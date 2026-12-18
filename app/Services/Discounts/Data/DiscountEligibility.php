<?php

namespace App\Services\Discounts\Data;

use InvalidArgumentException;

final readonly class DiscountEligibility
{
    /**
     * @param  array<int>  $productIds
     * @param  array<int>  $categoryIds
     * @param  array<int>  $collectionProductIds
     * @param  array<int>  $excludedProductIds
     * @param  array<int>  $excludedCategoryIds
     */
    public function __construct(
        public string $scope = 'all',
        public array $productIds = [],
        public array $categoryIds = [],
        public array $collectionProductIds = [],
        public array $excludedProductIds = [],
        public array $excludedCategoryIds = [],
        public bool $allowSaleItems = true,
        public bool $allowOfferItems = false,
        public ?string $itemAllowedKey = null,
    ) {
        if (! in_array($scope, ['all', 'products', 'categories', 'collections'], true)) {
            throw new InvalidArgumentException("Unsupported discount eligibility scope [{$scope}].");
        }
    }
}
