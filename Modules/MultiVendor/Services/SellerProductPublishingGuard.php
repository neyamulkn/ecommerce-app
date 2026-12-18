<?php

namespace Modules\MultiVendor\Services;

use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\MultiVendor\Models\Seller;

class SellerProductPublishingGuard
{
    public function __construct(private readonly SellerEntitlementService $entitlements) {}

    public function assertCanPublish(int $sellerId, int $additional = 1): void
    {
        $seller = Seller::query()->lockForUpdate()->findOrFail($sellerId);
        $published = EcommerceProduct::query()
            ->where('seller_id', $seller->id)
            ->where('status', 'published')
            ->count();

        $this->entitlements->assertWithinLimit(
            $seller,
            'product_listing_limit',
            $published,
            max(1, $additional),
            'Published product',
        );
    }
}
