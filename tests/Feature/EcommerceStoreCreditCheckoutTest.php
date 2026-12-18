<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Currency;
use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\SiteSetting;
use App\Models\User;
use App\Services\StoreCreditService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Modules\Ecommerce\Models\EcommerceCheckoutSession;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceCartService;
use Modules\Ecommerce\Services\EcommerceCheckoutService;
use Modules\Ecommerce\Services\EcommerceProductService;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceStoreCreditCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
        EcommerceSettingsService::forgetSharedCache();
    }

    public function test_cart_and_checkout_use_the_admin_configured_business_currency(): void
    {
        Currency::query()->create([
            'code' => 'EUR',
            'name' => 'Euro',
            'symbol' => '€',
            'symbol_position' => 'before',
            'decimal_places' => 2,
            'decimal_separator' => '.',
            'thousand_separator' => ',',
            'is_base' => true,
            'status' => Currency::STATUS_ACTIVE,
        ]);
        SiteSetting::query()->create([
            'key' => 'site_settings',
            'lang' => app()->getLocale(),
            'value' => ['currency' => 'EUR'],
            'type' => 'json',
        ]);
        $product = EcommerceProduct::query()->create([
            'title' => 'Currency Product',
            'slug' => 'currency-product',
            'short_description' => 'Currency test product',
            'product_type' => 'digital',
            'regular_price' => 25,
            'sku' => 'CURRENCY-001',
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $request = Request::create('/api/v1/checkout/start', 'POST');
        [$cart] = app(EcommerceCartService::class)->current($request);

        $result = app(EcommerceCheckoutService::class)->start($request, [
            'source' => 'direct',
            'product_id' => $product->id,
            'quantity' => 1,
        ]);

        $this->assertSame('EUR', $cart->currency);
        $this->assertSame('EUR', data_get($result, 'session.currency'));
        $this->assertDatabaseHas('ecommerce_checkout_sessions', ['currency' => 'EUR']);
    }

    public function test_customer_can_pay_a_full_order_with_store_credit_without_another_method(): void
    {
        InstalledPackage::query()->create([
            'slug' => 'ecommerce',
            'name' => 'Ecommerce',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => [
                'store_credit' => ['enabled' => true, 'allow_at_checkout' => true],
            ],
        ]);
        EcommerceSettingsService::forgetSharedCache();

        $user = User::factory()->create(['status' => 'active']);
        $customer = Customer::query()->create([
            'customer_code' => 'CUS-CHECKOUT',
            'name' => 'Checkout Customer',
            'email' => $user->email,
            'portal_user_id' => $user->id,
            'portal_enabled' => true,
            'status' => 'active',
        ]);
        app(StoreCreditService::class)->credit($customer, 125, 'USD', 'checkout-opening-credit');

        $product = EcommerceProduct::query()->create([
            'title' => 'Digital Product',
            'slug' => 'digital-product',
            'short_description' => 'Store Credit checkout product',
            'product_type' => 'digital',
            'regular_price' => 120,
            'sale_price' => 100,
            'sku' => 'DIGITAL-001',
            'stock' => 5,
            'manage_stock' => true,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $token = str()->random(64);
        $session = EcommerceCheckoutSession::query()->create([
            'token_hash' => hash('sha256', $token),
            'customer_id' => $customer->id,
            'source' => 'direct',
            'currency' => 'USD',
            'status' => 'active',
            'contact' => ['name' => $customer->name, 'email' => $customer->email],
            'expires_at' => now()->addHour(),
        ]);
        $session->items()->create([
            'product_id' => $product->id,
            'quantity' => 1,
        ]);

        $request = Request::create('/api/v1/checkout/place-order', 'POST');
        $request->headers->set('X-Checkout-Token', $token);
        $request->setUserResolver(fn () => $user);
        $checkout = app(EcommerceCheckoutService::class);

        $summary = $checkout->summary($session, $request, $token)['session'];
        $this->assertTrue($summary['store_credit']['enabled']);
        $this->assertSame('100.00', $summary['store_credit']['maximum_applicable']);
        $this->assertTrue($summary['can_place_order']);

        $result = $checkout->place($request, [
            'expected_grand_total' => 100,
            'contact' => ['name' => $customer->name, 'email' => $customer->email, 'phone' => null],
            'billing_same_as_shipping' => true,
            'apply_store_credit' => true,
            'payment_method' => null,
        ]);

        $order = EcommerceOrder::query()->findOrFail(data_get($result, 'order.id'));
        $order->load(['items', 'activeInvoice']);
        $this->assertSame('store_credit', $order->payment_method);
        $this->assertSame('paid', $order->payment_status);
        $this->assertSame(100.0, (float) $order->subtotal);
        $this->assertSame(0.0, (float) $order->discount_total);
        $this->assertSame(120.0, (float) $order->items->first()->regular_unit_price);
        $this->assertSame(100.0, (float) $order->items->first()->unit_price);
        $this->assertSame(0.0, (float) $order->items->first()->discount_total);
        $this->assertSame(100.0, (float) $order->activeInvoice->subtotal);
        $this->assertSame(0.0, (float) $order->activeInvoice->discount);
        $this->assertSame(100.0, (float) $order->activeInvoice->total);
        $this->assertSame(25.0, app(StoreCreditService::class)->balance($customer, 'USD'));
        $this->assertSame(4, $product->fresh()->stock);
        $this->assertDatabaseHas('ecommerce_stock_movements', [
            'order_id' => $order->id,
            'product_id' => $product->id,
            'movement_type' => 'order_reserved',
            'quantity_change' => -1,
            'created_by' => $user->id,
        ]);
        $this->assertDatabaseHas('payment_transactions', [
            'source_type' => EcommerceOrder::MORPH_CLASS,
            'source_id' => $order->id,
            'type' => 'payment',
            'method' => 'store_credit',
            'status' => 'completed',
            'amount' => 100,
        ]);

        $repeat = $checkout->place($request, [
            'expected_grand_total' => 100,
            'contact' => ['name' => $customer->name, 'email' => $customer->email, 'phone' => null],
            'billing_same_as_shipping' => true,
            'apply_store_credit' => true,
            'payment_method' => null,
        ]);
        $this->assertSame($order->id, data_get($repeat, 'order.id'));
        $this->assertSame(25.0, app(StoreCreditService::class)->balance($customer, 'USD'));
        $this->assertDatabaseCount('customer_store_credit_transactions', 2);
    }

    public function test_referenced_product_variant_is_updated_in_place_and_deactivated_when_removed(): void
    {
        $category = Category::query()->create([
            'module_key' => 'ecommerce',
            'name' => 'Clothing',
            'slug' => 'checkout-clothing',
            'status' => true,
        ]);
        $product = EcommerceProduct::query()->create([
            'title' => 'Variant Product',
            'slug' => 'variant-product',
            'short_description' => 'Variant sync test product',
            'product_type' => 'physical',
            'regular_price' => 120,
            'stock' => 5,
            'manage_stock' => true,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
            'variation_attributes' => [['attributeId' => 'color']],
        ]);
        $combination = [[
            'attributeId' => 'color',
            'attributeName' => 'Color',
            'value' => ['id' => 'black', 'name' => 'Black'],
        ]];
        $variant = $product->variants()->create([
            'combination' => $combination,
            'sku' => 'VARIANT-BLACK',
            'regular_price' => 120,
            'stock' => 5,
            'low_stock_threshold' => 1,
            'is_active' => true,
        ]);
        $session = EcommerceCheckoutSession::query()->create([
            'token_hash' => hash('sha256', str()->random(64)),
            'source' => 'direct',
            'currency' => 'USD',
            'status' => 'active',
            'expires_at' => now()->addHour(),
        ]);
        $session->items()->create([
            'product_id' => $product->id,
            'variant_id' => $variant->id,
            'quantity' => 1,
        ]);

        $updated = app(EcommerceProductService::class)->update($product, [
            'categories' => ['primary' => ['id' => $category->id]],
            'variants' => [[
                'id' => $variant->id,
                'combination' => $combination,
                'sku' => 'VARIANT-BLACK',
                'barcode' => null,
                'cost_price' => null,
                'regular_price' => 110,
                'sale_price' => 99,
                'stock' => 4,
                'low_stock_threshold' => 1,
                'weight' => null,
                'image' => null,
                'is_active' => true,
            ]],
        ]);

        $this->assertCount(1, $updated->variants);
        $this->assertSame($variant->id, $updated->variants->first()->id);
        $this->assertSame(110.0, (float) $updated->variants->first()->regular_price);
        $this->assertDatabaseHas('ecommerce_checkout_session_items', [
            'checkout_session_id' => $session->id,
            'variant_id' => $variant->id,
        ]);

        app(EcommerceProductService::class)->update($product, [
            'categories' => ['primary' => ['id' => $category->id]],
            'variants' => [],
        ]);

        $this->assertDatabaseHas('ecommerce_product_variants', [
            'id' => $variant->id,
            'is_active' => false,
        ]);
    }
}
