<?php

namespace Modules\MultiVendor\Services;

use App\Services\SiteSettingService;

class SellerPortalSettings
{
    /** One delivery charge for the whole order. */
    public const SHIPPING_PER_ORDER = 'order';

    /** Every seller ships its own parcel at the store's rates. */
    public const SHIPPING_PER_SELLER = 'seller';

    /** Every seller ships its own parcel and may set its own rates. */
    public const SHIPPING_SELLER_RATES = 'seller_rates';

    private const KEY = 'multi_vendor_portal_settings';

    public function all(): array
    {
        $saved = site_settings(self::KEY, [], null, true);

        return array_replace(
            config('multi-vendor.portal_defaults', []),
            is_array($saved) ? $saved : [],
        );
    }

    public function update(array $settings): array
    {
        SiteSettingService::updateOrCreate(self::KEY, $settings);

        return $this->all();
    }

    public function sellersManageFulfillment(): bool
    {
        return $this->all()['fulfillment_mode'] === 'seller';
    }

    public function sellersManageReturns(): bool
    {
        return $this->all()['return_management_mode'] === 'seller';
    }

    public function settlementHoldDays(): int
    {
        return max(0, (int) $this->all()['settlement_hold_days']);
    }

    public function minimumPayoutAmount(): float
    {
        return max(0, (float) $this->all()['minimum_payout_amount']);
    }

    public function shippingChargeMode(): string
    {
        return (string) $this->all()['shipping_charge_mode'];
    }

    public function sellersSetShippingRates(): bool
    {
        return $this->shippingChargeMode() === self::SHIPPING_SELLER_RATES;
    }

    /** One charge for the whole order belongs to no single seller, so the marketplace always keeps that one. */
    public function sellersReceiveShippingCharges(): bool
    {
        return $this->shippingChargeMode() !== self::SHIPPING_PER_ORDER
            && (bool) $this->all()['pay_shipping_to_sellers'];
    }

    public function sellersChooseCod(): bool
    {
        return (bool) $this->all()['sellers_choose_cod'];
    }

    public function commissionEnabled(): bool
    {
        return (bool) $this->all()['commission_enabled'];
    }
}
