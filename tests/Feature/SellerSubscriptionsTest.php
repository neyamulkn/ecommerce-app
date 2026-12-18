<?php

namespace Tests\Feature;

use Addons\SellerSubscriptions\Models\SellerSubscription;
use Addons\SellerSubscriptions\Models\SellerSubscriptionPlan;
use Addons\SellerSubscriptions\Providers\SellerSubscriptionsServiceProvider;
use Addons\SellerSubscriptions\Services\SellerSubscriptionCommissionBenefitResolver;
use Addons\SellerSubscriptions\Services\SellerSubscriptionService;
use App\Models\InstalledPackage;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceCouponService;
use Modules\Ecommerce\Services\EcommerceProductService;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Contracts\SellerEntitlementResolver;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Modules\MultiVendor\Services\SellerCommercialEntitlementGuard;
use Modules\MultiVendor\Services\SellerEntitlementService;
use Modules\MultiVendor\Services\SellerStaffService;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Modules\OffersPromotions\Services\OfferItemService;
use Modules\OffersPromotions\Services\SellerCouponService;
use Modules\OffersPromotions\Services\SellerOfferService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'MultiVendor', 'OffersPromotions')]
class SellerSubscriptionsTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        Cache::flush();
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
        $this->artisan('migrate', [
            '--path' => 'Modules/MultiVendor/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
        $this->artisan('migrate', [
            '--path' => 'Modules/OffersPromotions/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
        $this->artisan('migrate', [
            '--path' => 'Addons/SellerSubscriptions/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        InstalledPackage::query()->updateOrCreate(
            ['slug' => 'multi-vendor'],
            [
                'package_type' => InstalledPackage::TYPE_MODULE,
                'name' => 'Multi-Vendor',
                'provider' => MultiVendorServiceProvider::class,
                'status' => InstalledPackage::STATUS_ENABLED,
                'scope' => 'global',
                'source' => 'local',
            ],
        );

        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(MultiVendorServiceProvider::class);
        $this->app->register(OffersPromotionsServiceProvider::class);
        $this->app->register(SellerSubscriptionsServiceProvider::class);
    }

    public function test_addon_replaces_the_default_benefit_resolver_and_batches_sellers(): void
    {
        $firstSeller = $this->seller('First Seller');
        $secondSeller = $this->seller('Second Seller');
        $freePlan = $this->plan('Free Commission', 'free', null);
        $discountPlan = $this->plan('Half Commission', 'discount', 50);

        $this->subscription($firstSeller, $freePlan);
        $this->subscription($secondSeller, $discountPlan);

        $resolver = app(SellerCommissionBenefitResolver::class);
        $this->assertInstanceOf(SellerSubscriptionCommissionBenefitResolver::class, $resolver);

        DB::flushQueryLog();
        DB::enableQueryLog();
        $benefits = $resolver->forSellers(collect([$firstSeller->id, $secondSeller->id]));
        $queries = DB::getQueryLog();
        DB::disableQueryLog();

        $this->assertCount(1, $queries);
        $this->assertSame('free', $benefits->get($firstSeller->id)->behavior);
        $this->assertSame('discount', $benefits->get($secondSeller->id)->behavior);
        $this->assertSame(50.0, $benefits->get($secondSeller->id)->value);
        $this->assertSame('seller_subscription', $benefits->get($secondSeller->id)->sourceType);
    }

    public function test_assigning_a_plan_cancels_the_previous_subscription(): void
    {
        $actor = User::factory()->create();
        $seller = $this->seller('Plan Change Seller');
        $oldPlan = $this->plan('Starter', 'normal', null);
        $newPlan = $this->plan('Pro', 'override', 5);
        $oldSubscription = $this->subscription($seller, $oldPlan);

        $assigned = app(SellerSubscriptionService::class)->assign([
            'seller_id' => $seller->id,
            'plan_id' => $newPlan->id,
        ], $actor);

        $this->assertSame('cancelled', $oldSubscription->refresh()->status);
        $this->assertNotNull($oldSubscription->cancelled_at);
        $this->assertSame('active', $assigned->status);
        $this->assertSame($newPlan->id, $assigned->plan_id);
        $this->assertSame(1, SellerSubscription::query()
            ->where('seller_id', $seller->id)
            ->where('status', 'active')
            ->count());
    }

    public function test_structured_entitlements_are_cached_and_enforced(): void
    {
        $seller = $this->seller('Limited Seller');
        $plan = $this->plan('Limited', 'normal', null);
        $plan->entitlements()->createMany([
            ['feature_key' => 'product_listing_limit', 'value_type' => 'integer', 'value' => '1'],
            ['feature_key' => 'staff_account_limit', 'value_type' => 'integer', 'value' => '0'],
            ['feature_key' => 'campaign_participation', 'value_type' => 'boolean', 'value' => '1'],
        ]);
        $this->subscription($seller, $plan);

        $resolver = app(SellerEntitlementResolver::class);
        DB::flushQueryLog();
        DB::enableQueryLog();
        $first = $resolver->forSellers(collect([$seller->id]));
        $firstQueryCount = count(DB::getQueryLog());
        DB::flushQueryLog();
        $second = $resolver->forSellers(collect([$seller->id]));
        $secondQueryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertSame(1, $firstQueryCount);
        $this->assertSame(0, $secondQueryCount);
        $this->assertSame(1, $first->get($seller->id)['product_listing_limit']);
        $this->assertTrue($second->get($seller->id)['campaign_participation']);
        $this->assertSame(0, app(SellerEntitlementService::class)->limit($seller, 'staff_account_limit'));

        EcommerceProduct::query()->create([
            'seller_id' => $seller->id,
            'title' => 'Published product',
            'slug' => 'published-product',
            'short_description' => 'Published product',
            'regular_price' => 100,
            'stock' => 10,
            'status' => 'published',
        ]);
        $draft = EcommerceProduct::query()->create([
            'seller_id' => $seller->id,
            'title' => 'Draft product',
            'slug' => 'draft-product',
            'short_description' => 'Draft product',
            'regular_price' => 100,
            'stock' => 10,
            'status' => 'draft',
        ]);

        try {
            app(EcommerceProductService::class)->updateStatus([$draft->id], 'published');
            $this->fail('Publishing above the subscription limit should fail.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('subscription', $exception->errors());
        }

        $role = Role::query()->create([
            'name' => 'Store Manager',
            'slug' => 'store-manager-'.$seller->id,
            'role_for' => 'vendor',
            'seller_id' => $seller->id,
            'is_active' => true,
        ]);

        try {
            app(SellerStaffService::class)->create($seller, [
                'name' => 'Blocked Staff',
                'email' => 'blocked-staff@example.test',
                'password' => 'Password123!',
                'role_id' => $role->id,
                'status' => 'active',
            ]);
            $this->fail('Creating staff above the subscription limit should fail.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('subscription', $exception->errors());
        }

        $this->assertDatabaseMissing('users', ['email' => 'blocked-staff@example.test']);
    }

    public function test_commercial_limits_and_campaign_participation_are_enforced(): void
    {
        $seller = $this->seller('Commercial Seller');
        $plan = $this->plan('Commercial Starter', 'normal', null);
        $plan->entitlements()->createMany([
            ['feature_key' => 'offer_creation_limit', 'value_type' => 'integer', 'value' => '1'],
            ['feature_key' => 'coupon_creation_limit', 'value_type' => 'integer', 'value' => '1'],
            ['feature_key' => 'campaign_participation', 'value_type' => 'boolean', 'value' => '0'],
        ]);
        $this->subscription($seller, $plan);

        Offer::query()->create([
            'name' => 'Seller Offer One',
            'slug' => 'seller-offer-one',
            'benefit_type' => 'percentage_discount',
            'display_style' => 'standard',
            'created_by_type' => 'seller',
            'created_by_id' => $seller->id,
            'status' => 'active',
            'starts_at' => now(),
        ]);

        try {
            Offer::query()->create([
                'name' => 'Seller Offer Two',
                'slug' => 'seller-offer-two',
                'benefit_type' => 'percentage_discount',
                'display_style' => 'standard',
                'created_by_type' => 'seller',
                'created_by_id' => $seller->id,
                'status' => 'active',
                'starts_at' => now(),
            ]);
            $this->fail('Activating an offer above the subscription limit should fail.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('subscription', $exception->errors());
        }

        EcommerceCoupon::query()->create([
            'code' => 'SELLER-FIRST',
            'name' => 'Seller Coupon One',
            'created_by_type' => 'seller',
            'created_by_id' => $seller->id,
            'type' => 'percentage',
            'currency' => 'BDT',
            'value' => 10,
            'is_active' => true,
        ]);

        try {
            EcommerceCoupon::query()->create([
                'code' => 'SELLER-SECOND',
                'name' => 'Seller Coupon Two',
                'created_by_type' => 'seller',
                'created_by_id' => $seller->id,
                'type' => 'percentage',
                'currency' => 'BDT',
                'value' => 10,
                'is_active' => true,
            ]);
            $this->fail('Activating a coupon above the subscription limit should fail.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('subscription', $exception->errors());
        }

        try {
            app(SellerCommercialEntitlementGuard::class)->assertCampaignParticipation($seller);
            $this->fail('Campaign participation should be blocked by the plan.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('subscription', $exception->errors());
        }
    }

    public function test_seller_offer_flow_is_owned_product_scoped_and_reuses_the_offer_engine(): void
    {
        $seller = $this->seller('Offer Owner');
        $product = EcommerceProduct::query()->create([
            'seller_id' => $seller->id,
            'title' => 'Seller Product',
            'slug' => 'seller-product',
            'short_description' => 'Seller Product',
            'regular_price' => 1000,
            'stock' => 20,
            'status' => 'published',
            'visibility' => 'public',
        ]);

        $service = app(SellerOfferService::class);
        $offer = $service->create($seller, [
            'name' => 'Seller Weekend Offer',
            'slug' => 'seller-weekend-offer',
            'benefit_type' => 'percentage_discount',
            'display_style' => 'standard',
            'description' => null,
            'discount_type' => 'percentage',
            'discount_value' => 10,
            'pricing_mode' => 'automatic',
            'fixed_offer_price' => null,
            'minimum_offer_price' => null,
            'maximum_offer_price' => null,
            'minimum_purchase' => 0,
            'maximum_discount' => null,
            'starts_at' => now(),
            'ends_at' => now()->addDay(),
            'allow_coupons' => false,
            'customer_scope' => 'everyone',
            'settings' => [],
        ]);

        $this->assertSame('seller', $offer->created_by_type);
        $this->assertSame($seller->id, $offer->created_by_id);
        $this->assertSame('products', $offer->product_scope);
        $this->assertTrue($offer->participation_required);
        $this->assertFalse($offer->seller_participation);
        $this->assertSame('draft', $offer->status);

        $item = app(OfferItemService::class)->save(
            $offer,
            ['product_id' => $product->id, 'offer_quantity' => 5],
            $seller->user_id,
            $seller->id,
        );
        $this->assertSame('approved', $item->status);
        $this->assertSame($seller->id, $item->seller_id);

        $activated = $service->updateStatus($seller, $offer, 'active');
        $this->assertSame('active', $activated->status);
    }

    public function test_seller_coupon_only_discounts_selected_products_owned_by_that_seller(): void
    {
        $seller = $this->seller('Coupon Owner');
        $otherSeller = $this->seller('Other Seller');
        $ownProduct = EcommerceProduct::query()->create([
            'seller_id' => $seller->id,
            'title' => 'Own Product',
            'slug' => 'own-coupon-product',
            'short_description' => 'Own Product',
            'regular_price' => 100,
            'stock' => 10,
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $otherProduct = EcommerceProduct::query()->create([
            'seller_id' => $otherSeller->id,
            'title' => 'Other Product',
            'slug' => 'other-coupon-product',
            'short_description' => 'Other Product',
            'regular_price' => 100,
            'stock' => 10,
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $payload = [
            'name' => 'My Product Coupon',
            'code' => 'MYSELLER10',
            'type' => 'percentage',
            'value' => 10,
            'minimum_purchase' => 0,
            'maximum_discount' => null,
            'usage_limit' => null,
            'uses_per_customer' => null,
            'starts_at' => null,
            'ends_at' => null,
            'allow_sale_products' => true,
            'product_ids' => [$ownProduct->id],
        ];
        $service = app(SellerCouponService::class);
        $coupon = $service->create($seller, $payload);

        $this->assertFalse($coupon->is_active);
        $this->assertSame('seller', $coupon->created_by_type);
        $this->assertSame([$ownProduct->id], $coupon->resolvedConditions()['product_ids']);

        try {
            $service->update($seller, $coupon, [...$payload, 'product_ids' => [$otherProduct->id]]);
            $this->fail('A seller must not target another seller product.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('product_ids', $exception->errors());
        }

        $service->updateStatus($seller, $coupon, true);
        $result = app(EcommerceCouponService::class)->calculate($coupon->code, [
            [
                'id' => 1,
                'product_id' => $ownProduct->id,
                'category_ids' => [],
                'line_total' => 100,
                'shipping_charge' => 0,
                'is_sale' => false,
                'coupon_allowed' => true,
            ],
            [
                'id' => 2,
                'product_id' => $otherProduct->id,
                'category_ids' => [],
                'line_total' => 100,
                'shipping_charge' => 0,
                'is_sale' => false,
                'coupon_allowed' => true,
            ],
        ], null, $coupon->currency);

        $this->assertEquals(10.0, $result['discount_total']);
        $this->assertSame([1], array_keys($result['allocations']));
    }

    private function seller(string $name): Seller
    {
        return Seller::query()->create([
            'user_id' => User::factory()->create()->id,
            'display_name' => $name,
            'slug' => str($name)->slug().'-'.str()->random(6),
            'status' => 'active',
        ]);
    }

    private function plan(string $name, string $behavior, ?float $value): SellerSubscriptionPlan
    {
        return SellerSubscriptionPlan::query()->create([
            'name' => $name,
            'slug' => str($name)->slug().'-'.str()->random(6),
            'billing_interval' => 'monthly',
            'price' => 1000,
            'currency' => 'BDT',
            'commission_behavior' => $behavior,
            'commission_value' => $value,
            'trial_days' => 0,
            'status' => 'active',
            'sort_order' => 0,
        ]);
    }

    private function subscription(Seller $seller, SellerSubscriptionPlan $plan): SellerSubscription
    {
        return SellerSubscription::query()->create([
            'seller_id' => $seller->id,
            'plan_id' => $plan->id,
            'status' => 'active',
            'starts_at' => now()->subDay(),
            'current_period_starts_at' => now()->subDay(),
            'current_period_ends_at' => now()->addMonth(),
        ]);
    }
}
