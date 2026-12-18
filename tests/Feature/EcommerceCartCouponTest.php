<?php

namespace Tests\Feature;

use App\Services\CurrencyService;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce')]
class EcommerceCartCouponTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
        $this->mock(PackageStatusService::class)->shouldReceive('isRuntimeAllowed')
            ->andReturnUsing(fn (string $slug): bool => $slug === 'ecommerce');
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/Ecommerce/Routes/api.php'));
    }

    public function test_cart_coupon_is_previewed_rejected_when_invalid_and_carried_into_checkout(): void
    {
        $product = $this->product();
        $this->coupon();

        $added = $this->postJson('/api/v1/ecommerce/cart/items', ['product_id' => $product->id, 'quantity' => 2])
            ->assertOk();
        $token = $added->json('data.cart_token');
        $itemId = $added->json('data.cart.items.0.id');
        $headers = ['X-Cart-Token' => $token];

        $this->patchJson('/api/v1/ecommerce/cart/coupon', ['code' => 'save10'], $headers)
            ->assertOk()
            ->assertJsonPath('data.cart.coupon_code', 'SAVE10')
            ->assertJsonPath('data.cart.coupon_discount', '10.00')
            ->assertJsonPath('data.cart.subtotal', '200.00')
            ->assertJsonPath('data.cart.savings_total', '40.00');

        $this->patchJson('/api/v1/ecommerce/cart/coupon', ['code' => 'NOPE'], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('coupon');

        $this->getJson('/api/v1/ecommerce/cart', $headers)
            ->assertOk()
            ->assertJsonPath('data.cart.coupon_code', 'SAVE10');

        $this->postJson('/api/v1/ecommerce/checkout', ['source' => 'cart', 'cart_item_ids' => [$itemId]], $headers)
            ->assertCreated()
            ->assertJsonPath('data.session.applied_coupon_code', 'SAVE10')
            ->assertJsonPath('data.session.coupon_error', null);

        $this->patchJson('/api/v1/ecommerce/cart/coupon', ['code' => null], $headers)
            ->assertOk()
            ->assertJsonPath('data.cart.coupon_code', null)
            ->assertJsonPath('data.cart.coupon_discount', '0.00');
    }

    public function test_returning_customer_checkout_offers_the_last_delivery_address(): void
    {
        $product = $this->product();
        $user = \App\Models\User::factory()->create(['status' => 'active']);
        $customer = \App\Models\Customer::query()->forceCreate([
            'customer_code' => 'CUS-ADDR-1',
            'name' => 'Returning Buyer',
            'email' => 'returning@example.test',
            'portal_user_id' => $user->id,
        ]);
        \Modules\Ecommerce\Models\EcommerceOrder::query()->create([
            'order_number' => 'EC-ADDR-1',
            'customer_id' => $customer->id,
            'customer_name' => 'Returning Buyer',
            'currency' => 'USD',
            'subtotal' => 10, 'discount_total' => 0, 'shipping_total' => 0, 'tax_total' => 0, 'grand_total' => 10,
            'order_status' => 'completed',
            'payment_status' => 'paid',
            'shipping_address' => ['address' => 'House 12, Road 5', 'city' => 'Dhaka', 'country' => 'BD', 'name' => 'ignored'],
            'placed_at' => now()->subDay(),
        ]);

        $this->actingAs($user, 'sanctum');
        $added = $this->postJson('/api/v1/ecommerce/cart/items', ['product_id' => $product->id, 'quantity' => 1])->assertOk();
        $headers = ['X-Cart-Token' => $added->json('data.cart_token')];

        $this->postJson('/api/v1/ecommerce/checkout', ['source' => 'cart', 'cart_item_ids' => [$added->json('data.cart.items.0.id')]], $headers)
            ->assertCreated()
            ->assertJsonPath('data.session.saved_address', ['address' => 'House 12, Road 5', 'city' => 'Dhaka', 'country' => 'BD']);
    }
    private function product(): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'title' => 'Cart coupon product',
            'slug' => 'cart-coupon-product',
            'short_description' => 'Cart coupon product',
            'regular_price' => 120,
            'sale_price' => 100,
            'sku' => 'CART-COUPON-1',
            'status' => 'published',
            'visibility' => 'public',
            'product_type' => 'physical',
            'manage_stock' => false,
        ]);
    }

    private function coupon(): EcommerceCoupon
    {
        return EcommerceCoupon::query()->create([
            'code' => 'SAVE10',
            'name' => 'Save ten',
            'type' => 'fixed',
            'currency' => app(CurrencyService::class)->defaultCode(),
            'value' => 10,
            'minimum_purchase' => 0,
            'applies_to' => 'all',
            'customer_scope' => 'all',
            'is_active' => true,
            'conditions' => ['customer_rules' => [], 'first_order_only' => false, 'allow_sale_products' => true],
        ]);
    }
}
