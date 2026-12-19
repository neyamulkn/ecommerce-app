<?php

namespace Modules\Ecommerce\Services;

use Modules\Ecommerce\Contracts\SellerShippingPolicy;

/** A shop without sellers: everything in the order goes in one parcel. */
class SingleStoreShippingPolicy implements SellerShippingPolicy
{
    public function separateParcels(): bool
    {
        return false;
    }

    public function sellersReceiveCharges(): bool
    {
        return false;
    }

    public function rates(int $zoneId, array $sellerIds): array
    {
        return [];
    }

    public function sellerNames(array $sellerIds): array
    {
        return [];
    }

    public function sellersWithoutCod(array $sellerIds): array
    {
        return [];
    }
}
