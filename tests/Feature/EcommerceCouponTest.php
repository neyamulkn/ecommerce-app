<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\CustomerAudience;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceCouponService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceCouponTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
    }

    public function test_percentage_coupon_only_discounts_eligible_products_and_respects_the_cap(): void
    {
        $coupon = $this->coupon([
            'type' => 'percentage',
            'value' => 25,
            'maximum_discount' => 20,
            'applies_to' => 'products',
        ]);
        $coupon->targets()->create([
            'target_type' => 'product',
            'target_id' => 101,
            'is_exclusion' => false,
        ]);

        $result = $this->coupons()->calculate($coupon->code, [
            $this->item(1, 101, 100),
            $this->item(2, 202, 100),
        ], null, 'USD');

        $this->assertEquals(20.0, $result['discount_total']);
        $this->assertEquals([1 => 20.0], $result['allocations']);
    }

    public function test_coupon_rejects_expired_dates_and_exhausted_usage_limits(): void
    {
        $expired = $this->coupon([
            'code' => 'EXPIRED10',
            'ends_at' => now()->subMinute(),
        ]);

        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($expired->code, [$this->item(1, 101, 100)], null, 'USD'),
            'expired',
        );

        $limited = $this->coupon([
            'code' => 'LIMIT10',
            'usage_limit' => 1,
        ]);
        $order = $this->order(['metadata' => ['coupon' => ['id' => $limited->id]]]);
        $this->coupons()->consume($order, [
            'id' => $limited->id,
            'discount_total' => 10,
            'shipping_discount' => 0,
        ]);

        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($limited->code, [$this->item(1, 101, 100)], null, 'USD'),
            'total usage limit',
        );
    }

    public function test_per_customer_limit_does_not_block_a_different_customer(): void
    {
        $coupon = $this->coupon([
            'code' => 'ONE-EACH',
            'uses_per_customer' => 1,
        ]);
        $firstCustomer = $this->customer('CUS-COUPON-1', 'first@example.test');
        $secondCustomer = $this->customer('CUS-COUPON-2', 'second@example.test');
        $order = $this->order([
            'customer_id' => $firstCustomer->id,
            'customer_name' => $firstCustomer->name,
            'customer_email' => $firstCustomer->email,
            'metadata' => ['coupon' => ['id' => $coupon->id]],
        ]);
        $this->coupons()->consume($order, [
            'id' => $coupon->id,
            'discount_total' => 10,
            'shipping_discount' => 0,
        ]);

        $usage = $this->coupons()->usagePage($coupon)->items()[0];
        $this->assertSame($firstCustomer->id, $usage->customer_id);
        $this->assertSame($firstCustomer->email, $usage->customer_email);

        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($coupon->code, [$this->item(1, 101, 100)], $firstCustomer, 'USD'),
            'usage limit for this coupon',
        );

        $result = $this->coupons()->calculate(
            $coupon->code,
            [$this->item(1, 101, 100)],
            $secondCustomer,
            'USD',
        );

        $this->assertEquals(10.0, $result['discount_total']);
    }

    public function test_releasing_an_order_restores_coupon_capacity(): void
    {
        $coupon = $this->coupon([
            'code' => 'REUSABLE10',
            'usage_limit' => 1,
        ]);
        $order = $this->order(['metadata' => ['coupon' => ['id' => $coupon->id]]]);
        $this->coupons()->consume($order, [
            'id' => $coupon->id,
            'discount_total' => 10,
            'shipping_discount' => 0,
        ]);

        $this->coupons()->release($order);

        $result = $this->coupons()->calculate(
            $coupon->code,
            [$this->item(1, 101, 100)],
            null,
            'USD',
        );

        $this->assertEquals(10.0, $result['discount_total']);
        $this->assertDatabaseHas('ecommerce_coupon_usages', [
            'order_id' => $order->id,
            'coupon_id' => $coupon->id,
        ]);
        $this->assertNotNull(
            $this->getConnection()->table('ecommerce_coupon_usages')
                ->where('order_id', $order->id)
                ->value('released_at'),
        );
        $this->assertNotNull($this->coupons()->usageSummary($coupon)['last_used_at']);
    }

    public function test_duplicate_coupon_codes_are_rejected_by_the_service(): void
    {
        $payload = $this->savePayload('WELCOME10');
        $this->coupons()->save(new EcommerceCoupon, $payload);

        try {
            $this->coupons()->save(new EcommerceCoupon, $payload);
            $this->fail('A duplicate coupon code must not be saved.');
        } catch (ValidationException $exception) {
            $this->assertSame(
                'This coupon code is already in use.',
                $exception->errors()['code'][0] ?? null,
            );
        }

        $this->assertSame(1, EcommerceCoupon::query()->where('code', 'WELCOME10')->count());
    }

    public function test_exclusions_and_combination_rules_take_priority(): void
    {
        $coupon = $this->coupon([
            'conditions' => $this->conditions([
                'allow_sale_products' => false,
            ]),
        ]);
        $coupon->targets()->createMany([
            ['target_type' => 'product', 'target_id' => 101, 'is_exclusion' => true],
            ['target_type' => 'category', 'target_id' => 9, 'is_exclusion' => true],
        ]);

        $result = $this->coupons()->calculate($coupon->code, [
            $this->item(1, 101, 100),
            array_replace($this->item(2, 202, 100), ['category_ids' => [9]]),
            array_replace($this->item(3, 303, 100), ['is_sale' => true]),
            array_replace($this->item(4, 404, 100), ['offer_id' => 44, 'coupon_allowed' => false]),
            array_replace($this->item(5, 505, 100), ['coupon_allowed' => false]),
            $this->item(6, 606, 100),
        ], null, 'USD');

        $this->assertSame([6], array_keys($result['allocations']));
        $this->assertEquals(10.0, $result['discount_total']);
    }

    public function test_selected_customer_and_custom_history_rules_are_enforced(): void
    {
        $eligible = $this->customer('CUS-ELIGIBLE', 'eligible@example.test');
        $other = $this->customer('CUS-OTHER', 'other@example.test');
        $selected = $this->coupon([
            'code' => 'SELECTED10',
            'customer_scope' => 'selected',
        ]);
        $selected->targets()->create([
            'target_type' => 'customer',
            'target_id' => $eligible->id,
            'is_exclusion' => false,
        ]);

        $this->assertEquals(10.0, $this->coupons()->calculate(
            $selected->code,
            [$this->item(1, 101, 100)],
            $eligible,
            'USD',
        )['discount_total']);
        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($selected->code, [$this->item(1, 101, 100)], $other, 'USD'),
            'not available for your account',
        );

        $this->order([
            'customer_id' => $eligible->id,
            'customer_name' => $eligible->name,
            'customer_email' => $eligible->email,
            'order_status' => 'completed',
            'placed_at' => now(),
        ]);
        $matching = $this->coupon([
            'code' => 'HISTORY10',
            'customer_scope' => 'matching',
            'conditions' => $this->conditions(['customer_rules' => ['min_orders' => 1]]),
        ]);

        $this->assertEquals(10.0, $this->coupons()->calculate(
            $matching->code,
            [$this->item(1, 101, 100)],
            $eligible,
            'USD',
        )['discount_total']);
        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($matching->code, [$this->item(1, 101, 100)], $other, 'USD'),
            'does not meet',
        );
    }

    public function test_saved_audience_uses_the_same_completed_order_history(): void
    {
        $completedCustomer = $this->customer('CUS-COMPLETE', 'complete@example.test');
        $pendingCustomer = $this->customer('CUS-PENDING', 'pending@example.test');
        $this->order([
            'customer_id' => $completedCustomer->id,
            'customer_name' => $completedCustomer->name,
            'customer_email' => $completedCustomer->email,
            'order_status' => 'completed',
            'placed_at' => now(),
        ]);
        $this->order([
            'customer_id' => $pendingCustomer->id,
            'customer_name' => $pendingCustomer->name,
            'customer_email' => $pendingCustomer->email,
            'order_status' => 'pending',
            'placed_at' => now(),
        ]);
        $audience = CustomerAudience::query()->create([
            'name' => 'Customers with completed orders',
            'filters' => ['min_order_count' => 1],
            'is_active' => true,
        ]);
        $coupon = $this->coupon([
            'code' => 'AUDIENCE10',
            'customer_scope' => 'audiences',
        ]);
        $coupon->targets()->create([
            'target_type' => 'audience',
            'target_id' => $audience->id,
            'is_exclusion' => false,
        ]);

        $this->assertEquals(10.0, $this->coupons()->calculate(
            $coupon->code,
            [$this->item(1, 101, 100)],
            $completedCustomer,
            'USD',
        )['discount_total']);
        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($coupon->code, [$this->item(1, 101, 100)], $pendingCustomer, 'USD'),
            'not part of an eligible customer audience',
        );
    }

    public function test_manual_and_equivalent_dynamic_collections_are_resolved_once(): void
    {
        $manualProduct = $this->product('Manual product', 'manual-product', 'MANUAL-1');
        $dynamicProduct = $this->product('Dynamic product', 'dynamic-product', 'DYNAMIC-1', 'Acme');
        $manual = EcommerceCollection::query()->create([
            'name' => 'Manual',
            'slug' => 'manual',
            'mode' => 'manual',
            'status' => 'active',
        ]);
        $manual->products()->attach($manualProduct->id);
        $dynamicOne = EcommerceCollection::query()->create([
            'name' => 'Acme one',
            'slug' => 'acme-one',
            'mode' => 'dynamic',
            'status' => 'active',
            'rules' => ['brands' => ['Acme']],
        ]);
        $dynamicTwo = EcommerceCollection::query()->create([
            'name' => 'Acme duplicate',
            'slug' => 'acme-duplicate',
            'mode' => 'dynamic',
            'status' => 'active',
            'rules' => ['brands' => ['Acme']],
        ]);
        $coupon = $this->coupon([
            'code' => 'COLLECTION10',
            'applies_to' => 'collections',
        ]);
        foreach ([$manual, $dynamicOne, $dynamicTwo] as $collection) {
            $coupon->targets()->create([
                'target_type' => 'collection',
                'target_id' => $collection->id,
                'is_exclusion' => false,
            ]);
        }

        $result = $this->coupons()->calculate($coupon->code, [
            $this->item(1, $manualProduct->id, 100),
            $this->item(2, $dynamicProduct->id, 100),
        ], null, 'USD');

        $this->assertSame([1, 2], array_keys($result['allocations']));
    }

    public function test_free_shipping_only_uses_eligible_shipping_charge(): void
    {
        $coupon = $this->coupon([
            'code' => 'SHIPFREE',
            'type' => 'free_shipping',
            'value' => 0,
            'applies_to' => 'products',
        ]);
        $coupon->targets()->create([
            'target_type' => 'product',
            'target_id' => 101,
            'is_exclusion' => false,
        ]);

        $result = $this->coupons()->calculate($coupon->code, [
            array_replace($this->item(1, 101, 100), ['shipping_charge' => 12]),
            array_replace($this->item(2, 202, 100), ['shipping_charge' => 20]),
        ], null, 'USD');

        $this->assertEquals(12.0, $result['shipping_discount']);
        $this->assertEquals(0.0, $result['discount_total']);
    }

    public function test_first_order_rule_rechecks_existing_non_cancelled_orders(): void
    {
        $customer = $this->customer('CUS-FIRST', 'first-order@example.test');
        $coupon = $this->coupon([
            'code' => 'FIRST10',
            'conditions' => $this->conditions(['first_order_only' => true]),
        ]);

        $this->assertEquals(10.0, $this->coupons()->calculate(
            $coupon->code,
            [$this->item(1, 101, 100)],
            $customer,
            'USD',
        )['discount_total']);

        $this->order([
            'customer_id' => $customer->id,
            'customer_name' => $customer->name,
            'customer_email' => $customer->email,
            'order_status' => 'pending',
            'placed_at' => now(),
        ]);

        $this->assertCouponRejected(
            fn () => $this->coupons()->calculate($coupon->code, [$this->item(1, 101, 100)], $customer, 'USD'),
            'first order only',
        );
    }

    public function test_allowed_offer_lines_still_respect_explicit_offer_exclusion(): void
    {
        $coupon = $this->coupon([
            'code' => 'OFFERS10',
        ]);

        $result = $this->coupons()->calculate($coupon->code, [
            array_replace($this->item(1, 101, 100), ['offer_id' => 11]),
            array_replace($this->item(2, 202, 100), [
                'offer_id' => 22,
                'coupon_allowed' => false,
            ]),
            $this->item(3, 303, 100),
        ], null, 'USD');

        $this->assertSame([1, 3], array_keys($result['allocations']));
    }

    public function test_usage_history_filters_by_customer_status_and_used_date(): void
    {
        $coupon = $this->coupon(['code' => 'FILTER10']);
        $alice = $this->customer('CUS-ALICE', 'alice@example.test');
        $bob = $this->customer('CUS-BOB', 'bob@example.test');
        $appliedOrder = $this->order([
            'order_number' => 'EC-APPLIED-1001',
            'customer_id' => $alice->id,
            'customer_name' => 'Alice Customer',
            'customer_email' => $alice->email,
            'metadata' => ['coupon' => ['id' => $coupon->id]],
        ]);
        $releasedOrder = $this->order([
            'order_number' => 'EC-RELEASED-1002',
            'customer_id' => $bob->id,
            'customer_name' => 'Bob Customer',
            'customer_email' => $bob->email,
            'metadata' => ['coupon' => ['id' => $coupon->id]],
        ]);
        foreach ([$appliedOrder, $releasedOrder] as $order) {
            $this->coupons()->consume($order, [
                'id' => $coupon->id,
                'discount_total' => 10,
                'shipping_discount' => 0,
            ]);
        }
        $this->getConnection()->table('ecommerce_coupon_usages')
            ->where('order_id', $appliedOrder->id)
            ->update(['created_at' => '2026-09-10 10:00:00']);
        $this->getConnection()->table('ecommerce_coupon_usages')
            ->where('order_id', $releasedOrder->id)
            ->update(['created_at' => '2026-09-20 10:00:00']);
        $this->coupons()->release($releasedOrder);

        $this->assertSame(1, $this->coupons()->usagePage($coupon, ['search' => 'Alice'])->total());
        $this->assertSame(
            'EC-RELEASED-1002',
            $this->coupons()->usagePage($coupon, ['status' => 'released'])->items()[0]->order_number,
        );
        $this->assertSame(
            'EC-RELEASED-1002',
            $this->coupons()->usagePage($coupon, ['date_from' => '2026-09-15'])->items()[0]->order_number,
        );
        $this->assertSame(
            'EC-APPLIED-1001',
            $this->coupons()->usagePage($coupon, ['date_to' => '2026-09-15'])->items()[0]->order_number,
        );
    }

    private function coupons(): EcommerceCouponService
    {
        return app(EcommerceCouponService::class);
    }

    private function coupon(array $attributes = []): EcommerceCoupon
    {
        return EcommerceCoupon::query()->create(array_merge([
            'code' => 'SAVE10',
            'name' => 'Save ten',
            'type' => 'fixed',
            'currency' => 'USD',
            'value' => 10,
            'minimum_purchase' => 0,
            'maximum_discount' => null,
            'applies_to' => 'all',
            'customer_scope' => 'all',
            'usage_limit' => null,
            'uses_per_customer' => null,
            'is_active' => true,
            'starts_at' => null,
            'ends_at' => null,
            'conditions' => $this->conditions(),
        ], $attributes));
    }

    private function conditions(array $overrides = []): array
    {
        return array_merge([
            'customer_rules' => [],
            'first_order_only' => false,
            'allow_sale_products' => true,
        ], $overrides);
    }

    private function item(int $id, int $productId, float $lineTotal): array
    {
        return [
            'id' => $id,
            'product_id' => $productId,
            'category_ids' => [],
            'line_total' => $lineTotal,
            'shipping_charge' => 0,
            'is_sale' => false,
            'coupon_allowed' => true,
        ];
    }

    private function customer(string $code, string $email): Customer
    {
        return Customer::query()->create([
            'customer_code' => $code,
            'name' => $code,
            'email' => $email,
            'status' => 'active',
        ]);
    }

    private function product(string $title, string $slug, string $sku, ?string $brand = null): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'title' => $title,
            'slug' => $slug,
            'short_description' => $title,
            'regular_price' => 100,
            'sku' => $sku,
            'brand' => $brand,
            'status' => 'published',
        ]);
    }

    private function order(array $attributes = []): EcommerceOrder
    {
        return EcommerceOrder::query()->create(array_merge([
            'order_number' => 'ORD-'.str()->upper(str()->random(10)),
            'customer_name' => 'Coupon Customer',
            'customer_email' => 'coupon@example.test',
            'currency' => 'USD',
            'subtotal' => 100,
            'discount_total' => 10,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 90,
            'order_status' => 'confirmed',
            'payment_status' => 'unpaid',
            'payment_method' => 'cash_on_delivery',
        ], $attributes));
    }

    private function savePayload(string $code): array
    {
        return [
            'code' => $code,
            'name' => 'Welcome coupon',
            'type' => 'percentage',
            'value' => 10,
            'minimum_purchase' => 0,
            'maximum_discount' => 50,
            'usage_limit' => null,
            'uses_per_customer' => null,
            'is_active' => true,
            'starts_at' => null,
            'ends_at' => null,
            'conditions' => [
                'applies_to' => 'all',
                'customer_scope' => 'all',
                'product_ids' => [],
                'category_ids' => [],
                'collection_ids' => [],
                'customer_ids' => [],
                'audience_ids' => [],
                'excluded_product_ids' => [],
                'excluded_category_ids' => [],
                'customer_rules' => [],
                'first_order_only' => false,
                'allow_sale_products' => true,
            ],
        ];
    }

    private function assertCouponRejected(callable $callback, string $message): void
    {
        try {
            $callback();
            $this->fail('The coupon was expected to be rejected.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString($message, $exception->errors()['coupon'][0] ?? '');
        }
    }
}
