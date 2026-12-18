<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Collection;
use Modules\MultiVendor\Contracts\SellerEntitlementResolver;

class DefaultSellerEntitlementResolver implements SellerEntitlementResolver
{
    public function forSellers(Collection $sellerIds): Collection
    {
        return $sellerIds
            ->filter()
            ->mapWithKeys(fn ($sellerId): array => [(int) $sellerId => []]);
    }
}
