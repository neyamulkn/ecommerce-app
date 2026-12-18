<?php

namespace Modules\MultiVendor\Contracts;

use Illuminate\Support\Collection;

interface SellerEntitlementResolver
{
    /**
     * Resolve all subscription entitlements in one operation.
     *
     * @param  Collection<int, int>  $sellerIds
     * @return Collection<int, array<string, bool|int|string|null>>
     */
    public function forSellers(Collection $sellerIds): Collection;
}
