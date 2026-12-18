<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;

class SellerCommercialEntitlementGuard
{
    public function __construct(private readonly SellerEntitlementService $entitlements) {}

    public function assertOfferActivation(int $sellerId, ?int $exceptOfferId = null): void
    {
        $seller = $this->lockedSeller($sellerId);
        $used = DB::table('offers')
            ->where('created_by_type', 'seller')
            ->where('created_by_id', $seller->id)
            ->where('status', 'active')
            ->whereNull('deleted_at')
            ->when($exceptOfferId, fn ($query) => $query->where('id', '!=', $exceptOfferId))
            ->count();

        $this->entitlements->assertWithinLimit(
            $seller,
            'offer_creation_limit',
            $used,
            1,
            'Active offer',
        );
    }

    public function assertCouponActivation(int $sellerId, ?int $exceptCouponId = null): void
    {
        $seller = $this->lockedSeller($sellerId);
        $used = DB::table('ecommerce_coupons')
            ->where('created_by_type', 'seller')
            ->where('created_by_id', $seller->id)
            ->where('is_active', true)
            ->whereNull('deleted_at')
            ->when($exceptCouponId, fn ($query) => $query->where('id', '!=', $exceptCouponId))
            ->count();

        $this->entitlements->assertWithinLimit(
            $seller,
            'coupon_creation_limit',
            $used,
            1,
            'Active coupon',
        );
    }

    public function assertCampaignParticipation(Seller|int $seller): void
    {
        if ($this->entitlements->allowed($seller, 'campaign_participation', true)) {
            return;
        }

        throw ValidationException::withMessages([
            'subscription' => ['Your current subscription does not include marketplace campaign participation.'],
        ]);
    }

    private function lockedSeller(int $sellerId): Seller
    {
        return Seller::query()->lockForUpdate()->findOrFail($sellerId);
    }
}
