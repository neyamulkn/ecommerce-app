<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Services\EcommerceCouponService;
use Modules\MultiVendor\Models\Seller;

class SellerCouponService
{
    public function __construct(
        private readonly EcommerceCouponService $coupons,
    ) {}

    public function create(Seller $seller, array $data): EcommerceCoupon
    {
        $this->assertOwnProducts($seller, $data['product_ids']);

        return DB::transaction(function () use ($seller, $data): EcommerceCoupon {
            $coupon = new EcommerceCoupon([
                'created_by_type' => 'seller',
                'created_by_id' => $seller->id,
                'is_active' => false,
            ]);

            return $this->coupons->save($coupon, $this->payload($data, false));
        });
    }

    public function update(Seller $seller, EcommerceCoupon $coupon, array $data): EcommerceCoupon
    {
        $coupon = $this->owned($seller, $coupon);
        $this->assertOwnProducts($seller, $data['product_ids']);

        return $this->coupons->save($coupon, $this->payload($data, $coupon->is_active));
    }

    public function updateStatus(Seller $seller, EcommerceCoupon $coupon, bool $active): EcommerceCoupon
    {
        $coupon = $this->owned($seller, $coupon);

        return $this->coupons->updateStatus($coupon, $active);
    }

    public function owned(Seller $seller, EcommerceCoupon $coupon): EcommerceCoupon
    {
        abort_unless(
            $coupon->created_by_type === 'seller' && (int) $coupon->created_by_id === (int) $seller->id,
            404,
        );

        return $coupon;
    }

    private function assertOwnProducts(Seller $seller, array $productIds): void
    {
        $ids = collect($productIds)->map(fn ($id): int => (int) $id)->unique()->values();
        $owned = DB::table('ecommerce_products')
            ->where('seller_id', $seller->id)
            ->whereNull('deleted_at')
            ->whereIn('id', $ids)
            ->count();

        if ($owned !== $ids->count()) {
            throw ValidationException::withMessages([
                'product_ids' => ['Select only products that belong to your store.'],
            ]);
        }
    }

    private function payload(array $data, bool $isActive): array
    {
        return [
            'name' => $data['name'],
            'code' => $data['code'],
            'type' => $data['type'],
            'value' => $data['value'],
            'minimum_purchase' => $data['minimum_purchase'],
            'maximum_discount' => $data['maximum_discount'],
            'usage_limit' => $data['usage_limit'],
            'uses_per_customer' => $data['uses_per_customer'],
            'starts_at' => $data['starts_at'],
            'ends_at' => $data['ends_at'],
            'is_active' => $isActive,
            'conditions' => [
                'applies_to' => 'products',
                'product_ids' => $data['product_ids'],
                'category_ids' => [],
                'collection_ids' => [],
                'customer_scope' => 'all',
                'customer_ids' => [],
                'audience_ids' => [],
                'customer_rules' => [],
                'excluded_product_ids' => [],
                'excluded_category_ids' => [],
                'first_order_only' => false,
                'allow_sale_products' => $data['allow_sale_products'],
            ],
        ];
    }
}
