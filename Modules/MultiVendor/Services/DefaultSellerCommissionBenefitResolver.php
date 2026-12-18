<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Collection;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Data\SellerCommissionBenefit;

class DefaultSellerCommissionBenefitResolver implements SellerCommissionBenefitResolver
{
    public function forSellers(Collection $sellerIds): Collection
    {
        return $sellerIds
            ->unique()
            ->mapWithKeys(fn (int $sellerId): array => [
                $sellerId => SellerCommissionBenefit::normal(),
            ]);
    }
}
