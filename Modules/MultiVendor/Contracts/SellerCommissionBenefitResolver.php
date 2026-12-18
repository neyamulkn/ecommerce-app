<?php

namespace Modules\MultiVendor\Contracts;

use Illuminate\Support\Collection;
use Modules\MultiVendor\Data\SellerCommissionBenefit;

interface SellerCommissionBenefitResolver
{
    /**
     * Resolve benefits in one operation so a future subscription add-on can
     * avoid one query per seller.
     *
     * @param  Collection<int, int>  $sellerIds
     * @return Collection<int, SellerCommissionBenefit>
     */
    public function forSellers(Collection $sellerIds): Collection;
}
