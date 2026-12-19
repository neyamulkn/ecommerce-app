<?php

namespace Modules\Ecommerce\Contracts;

use Modules\Ecommerce\Data\ShippingRate;

/** How delivery works when products belong to different sellers. A marketplace module binds its own version. */
interface SellerShippingPolicy
{
    /** Whether every seller ships (and charges for) its own parcel instead of one parcel per order. */
    public function separateParcels(): bool;

    /** Whether the delivery charge of a seller's parcel is paid out to that seller. */
    public function sellersReceiveCharges(): bool;

    /**
     * Rates sellers set for a zone themselves; a seller without one uses the zone's rate.
     *
     * @param  array<int, int>  $sellerIds
     * @return array<int, ShippingRate> keyed by seller id
     */
    public function rates(int $zoneId, array $sellerIds): array;

    /**
     * @param  array<int, int>  $sellerIds
     * @return array<int, string> keyed by seller id
     */
    public function sellerNames(array $sellerIds): array;

    /**
     * Which of these sellers do not take cash on delivery.
     *
     * @param  array<int, int>  $sellerIds
     * @return array<int, string> names keyed by seller id
     */
    public function sellersWithoutCod(array $sellerIds): array;
}
