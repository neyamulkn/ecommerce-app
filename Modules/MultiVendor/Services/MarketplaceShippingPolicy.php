<?php

namespace Modules\MultiVendor\Services;

use Modules\Ecommerce\Contracts\SellerShippingPolicy;
use Modules\Ecommerce\Data\ShippingRate;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerShippingRate;

/** Delivery charges in a marketplace, as chosen in Marketplace settings → Delivery charges. */
class MarketplaceShippingPolicy implements SellerShippingPolicy
{
    public function __construct(private readonly SellerPortalSettings $settings) {}

    public function separateParcels(): bool
    {
        return $this->settings->shippingChargeMode() !== SellerPortalSettings::SHIPPING_PER_ORDER;
    }

    public function sellersReceiveCharges(): bool
    {
        return $this->settings->sellersReceiveShippingCharges();
    }

    public function rates(int $zoneId, array $sellerIds): array
    {
        if (! $this->settings->sellersSetShippingRates()) {
            return [];
        }

        return SellerShippingRate::query()
            ->where('zone_id', $zoneId)
            ->whereIn('seller_id', $sellerIds)
            ->get()
            ->mapWithKeys(fn (SellerShippingRate $rate): array => [$rate->seller_id => ShippingRate::fromRow($rate)])
            ->all();
    }

    public function sellerNames(array $sellerIds): array
    {
        return Seller::query()->whereIn('id', $sellerIds)->pluck('display_name', 'id')->all();
    }

    public function sellersWithoutCod(array $sellerIds): array
    {
        return Seller::query()
            ->whereIn('id', $sellerIds)
            ->where('accepts_cod', false)
            ->pluck('display_name', 'id')
            ->all();
    }
}
