<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Location;
use App\Models\PaymentMethod;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceShippingZone;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceAdminOrderService;
use Modules\Ecommerce\Services\EcommerceCodService;
use Modules\Ecommerce\Services\EcommerceOfflinePaymentService;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\Ecommerce\Services\EcommerceShippingZoneService;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Modules\MultiVendor\Services\SellerPortalSettings;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce', 'MultiVendor')]
class EcommerceCashOnDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private array $cod = [];

    private Location $city;

    private EcommerceShippingZone $zone;

    protected function afterRefreshingDatabase(): void
    {
        foreach (['Ecommerce', 'MultiVendor'] as $module) {
            $this->artisan('migrate', ['--path' => "Modules/{$module}/Database/Migrations", '--force' => true])->assertExitCode(0);
        }
        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(MultiVendorServiceProvider::class);
        $this->mock(PackageStatusService::class)->shouldReceive('isRuntimeAllowed')
            ->andReturnUsing(fn (string $slug): bool => in_array($slug, ['ecommerce', 'multi-vendor'], true));
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/Ecommerce/Routes/api.php'));

        foreach (['cash' => 'cash', 'bank_transfer' => 'bank'] as $key => $type) {
            PaymentMethod::query()->updateOrCreate(['key' => $key], [
                'name' => ucfirst($type), 'direction' => 'receive', 'is_active' => true, 'is_checkout_enabled' => true,
                'configuration' => ['type' => $type],
            ]);
        }

        $country = Location::query()->create(['type' => 'country', 'name' => 'Bangladesh', 'slug' => 'bangladesh', 'status' => true]);
        $this->city = Location::query()->create(['parent_id' => $country->id, 'type' => 'city', 'name' => 'Dhaka City', 'slug' => 'dhaka-city', 'status' => true]);
        $this->zone = app(EcommerceShippingZoneService::class)->save(new EcommerceShippingZone, [
            'name' => 'Inside Dhaka', 'base_charge' => 60, 'included_weight' => 5, 'extra_charge' => 0,
            'is_fallback' => false, 'is_active' => true, 'location_ids' => [$this->city->id],
        ])->refresh();
    }

    public function test_the_charge_is_added_only_for_cash_on_delivery(): void
    {
        $this->rules(['fee_type' => 'percent', 'fee_value' => 1]);
        $headers = $this->startCheckout($this->product('Lamp', ['regular_price' => 940]));

        $this->checkoutSession($headers, 'bank_transfer')
            ->assertJsonPath('data.session.payment_fee', '0.00')
            ->assertJsonPath('data.session.grand_total', '1000.00')
            ->assertJsonPath('data.session.payment_methods.0.cod.fee', 10);
        $this->checkoutSession($headers, 'cash')
            ->assertJsonPath('data.session.payment_fee', '10.00')
            ->assertJsonPath('data.session.grand_total', '1010.00');

        // The total without the charge is no longer what this customer agreed to.
        $this->placeOrder($headers, 1000)->assertJsonValidationErrors('pricing');
        $this->placeOrder($headers, 1010)->assertCreated();
        $order = EcommerceOrder::query()->firstOrFail();
        $this->assertEquals([10, 1010], [$order->payment_fee, $order->grand_total]);
        $this->assertSame('Cash on delivery', $order->metadata['payment_method_name']);
        $this->assertEquals([1010, 70], [$order->activeInvoice->total, $order->activeInvoice->service_fee]);
    }

    public function test_large_orders_can_be_free_of_the_charge(): void
    {
        $this->rules(['fee_type' => 'fixed', 'fee_value' => 25, 'fee_free_from' => 500]);

        $this->assertEquals(25, $this->offer($this->product('Small', ['regular_price' => 400]))['fee']);
        $this->assertEquals(0, $this->offer($this->product('Large', ['regular_price' => 440]))['fee']);
    }

    public function test_the_shop_an_area_a_product_or_a_seller_can_refuse_it(): void
    {
        $seller = $this->seller('Shop A');
        $plain = $this->product('Plain');
        $sold = $this->product('Sold', ['seller_id' => $seller->id]);
        $this->assertTrue($this->offer($plain)['available']);
        $this->assertTrue($this->offer($sold)['available']);

        $refused = $this->offer($this->product('Gold ring', ['cod_allowed' => false]));
        $this->assertSame(['product' => 'Gold ring'], $refused['reason']['values']);

        $seller->update(['accepts_cod' => false]);
        $this->assertSame(['shop' => 'Shop A'], $this->offer($sold)['reason']['values']);
        $this->assertTrue($this->offer($plain)['available']);

        app(EcommerceShippingZoneService::class)->save($this->zone, ['cod_allowed' => false, 'is_fallback' => false, 'location_ids' => [$this->city->id]]);
        $this->assertSame('Not available in your delivery area.', $this->offer($plain)['reason']['text']);
        $headers = $this->startCheckout($plain);
        $this->placeOrder($headers, 160)->assertJsonValidationErrors('payment_method');
        $this->placeOrder($headers, 160, ['payment_method' => 'bank_transfer'])->assertCreated();

        $this->rules(['enabled' => false]);
        $headers = $this->startCheckout($plain);
        $this->assertSame(['bank_transfer'], array_column($this->checkoutSession($headers)->json('data.session.payment_methods'), 'key'));
        $this->placeOrder($headers, 160)->assertJsonValidationErrors('payment_method');
        $this->postJson('/api/v1/ecommerce/shipping/quote', ['product_id' => $plain->id, 'quantity' => 1, 'location_id' => $this->city->id])
            ->assertOk()->assertJsonPath('data.cod', null);
    }

    public function test_order_size_and_new_customers_can_be_limited(): void
    {
        $this->rules(['minimum_order' => 100, 'maximum_order' => 1000, 'new_customer_maximum' => 500]);
        $customer = $this->customer();
        $offer = fn (float $price, ?Customer $customer = null): array => $this->offer($this->product('P'.$price, ['regular_price' => $price]), $customer);

        $this->assertFalse($offer(30)['available']);
        $this->assertTrue($offer(400)['available']);
        $this->assertEquals(['amount' => 500], $offer(600, $customer)['reason']['values']);

        $this->order($customer, 'completed');
        $this->assertTrue($offer(600, $customer)['available']);
        $this->assertEquals(['amount' => 1000], $offer(1200, $customer)['reason']['values']);

        $this->rules(['allow_guests' => false]);
        $this->assertFalse($offer(400)['available']);
        $this->assertTrue($offer(400, $customer)['available']);
    }

    public function test_repeated_cancellations_stop_it_for_the_customer_and_the_phone_number(): void
    {
        $this->rules(['block_after_cancellations' => 2]);
        $product = $this->product('Book');
        $this->order(null, 'cancelled');
        $this->order(null, 'cancelled', cod: false);
        $headers = $this->startCheckout($product);
        $this->placeOrder($headers, 160)->assertCreated();

        $this->order(null, 'cancelled');
        $this->placeOrder($this->startCheckout($product), 160)->assertJsonValidationErrors('payment_method');
        // Another phone number is another customer.
        $this->placeOrder($this->startCheckout($product), 160, ['contact' => ['name' => 'Other', 'phone' => '01800000000']])->assertCreated();

        // Someone who received more than they cancelled is trusted.
        $customer = $this->customer();
        foreach (['cancelled', 'cancelled', 'completed', 'completed'] as $status) {
            $this->order($customer, $status, phone: '01900000000');
        }
        $this->assertTrue($this->offer($product, $customer)['available']);
        $this->order($customer, 'cancelled', phone: '01900000000');
        $this->assertFalse($this->offer($product, $customer)['available']);
    }

    public function test_an_advance_needs_its_transaction_number(): void
    {
        $this->rules(['advance_type' => 'shipping', 'advance_instructions' => 'Send to 01700']);
        $headers = $this->startCheckout($this->product('Book'));
        $this->checkoutSession($headers, 'cash')
            ->assertJsonPath('data.session.payment_methods.0.cod.advance', 60)
            ->assertJsonPath('data.session.payment_methods.0.instructions', 'Send to 01700')
            ->assertJsonPath('data.session.payment_methods.0.requires_reference', true);

        $this->placeOrder($headers, 160)->assertJsonValidationErrors('payment_reference');
        $this->placeOrder($headers, 160, ['payment_reference' => 'TX1'])->assertCreated();
        $order = EcommerceOrder::query()->firstOrFail();
        $this->assertEquals(60, $order->metadata['cod']['advance']);
        $this->assertSame('pending_review', $order->metadata['payment_submission']['status']);

        // Only the advance was received: the courier still collects the rest.
        app(EcommerceOfflinePaymentService::class)->verify($order, null);
        $invoice = $order->activeInvoice()->firstOrFail();
        $this->assertEquals([60, 100], [$invoice->paid_amount, $invoice->due_amount]);
    }

    public function test_cancelling_items_lowers_a_percentage_charge(): void
    {
        $this->rules(['fee_type' => 'percent', 'fee_value' => 10]);
        $this->placeOrder($this->startCheckout($this->product('Cup'), 2), 286)->assertCreated();
        $order = EcommerceOrder::query()->with('items')->firstOrFail();
        $this->assertEquals(26, $order->payment_fee);
        $cancel = fn () => app(EcommerceOrderItemCancellationService::class)->cancel(
            $order->refresh(), ['items' => [['order_item_id' => $order->items->first()->id, 'quantity' => 1]], 'reason' => 'Out of stock'], null,
        );

        $cancel();
        $this->assertEquals([13, 173], [$order->refresh()->payment_fee, $order->grand_total]);
        $this->assertEquals(173, $order->activeInvoice()->value('total'));
    }

    public function test_a_seller_can_switch_it_off_only_when_the_marketplace_allows_it(): void
    {
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/MultiVendor/Routes/api.php'));
        $seller = $this->seller('Shop A');
        $seller->user->update(['timezone' => 'Asia/Dhaka']);
        $this->actingAs($seller->user, 'seller');

        $this->putJson('/api/v1/seller/profile', ['accepts_cod' => false])->assertOk()
            ->assertJsonPath('data.accepts_cod', false)
            ->assertJsonPath('data.user.timezone', 'Asia/Dhaka');

        $portal = app(SellerPortalSettings::class);
        $portal->update([...$portal->all(), 'sellers_choose_cod' => false]);
        $this->putJson('/api/v1/seller/profile', ['accepts_cod' => true])->assertForbidden();
        $this->assertFalse($seller->fresh()->accepts_cod);
    }

    public function test_staff_orders_use_the_charge_or_their_own(): void
    {
        $this->rules(['fee_type' => 'fixed', 'fee_value' => 20]);
        $service = app(EcommerceAdminOrderService::class);
        $this->assertTrue($service->options()['cod_available']);
        $data = [
            'customer_mode' => 'walk_in', 'walk_in_customer' => ['name' => 'Walk in', 'phone' => '01700000000'],
            'items' => [['product_id' => $this->product('Lamp')->id, 'variant_id' => null, 'quantity' => 1]],
            'discount_type' => 'fixed', 'discount_value' => 0, 'shipping_total' => 60,
            'shipping_address' => ['address' => 'Road 1'], 'order_source' => 'phone',
        ];
        $quote = fn (array $extra): array => $service->quote(Request::create('/'), [...$data, ...$extra]);

        $this->assertEquals(160, $quote(['payment_mode' => 'pay_later'])['grand_total']);
        $this->assertEquals(180, $quote(['payment_mode' => 'cash_on_delivery'])['grand_total']);
        $this->assertEquals(160, $quote(['payment_mode' => 'cash_on_delivery', 'payment_fee' => 0])['grand_total']);

        $order = $service->create(Request::create('/'), [...$data, 'payment_mode' => 'cash_on_delivery'], null);
        $this->assertSame('cash', $order->payment_method);
        $this->assertEquals([20, 180], [$order->payment_fee, $order->grand_total]);
    }

    private function rules(array $rules): void
    {
        $this->cod = [...$this->cod, ...$rules];
        $settings = app(EcommerceSettingsService::class);
        $settings->refresh();
        $all = $settings->all();
        $all['cod'] = [...$all['cod'], ...$this->cod];
        (fn () => $this->settings = $all)->call($settings);
        $this->app->instance(EcommerceSettingsService::class, $settings);
    }

    private function offer(EcommerceProduct $product, ?Customer $customer = null): array
    {
        return app(EcommerceCodService::class)->offer(collect([$product->fresh()]), (float) $product->regular_price + 60, 60, $this->city->id, $customer);
    }

    private function order(?Customer $customer, string $status, bool $cod = true, string $phone = '01700000000'): void
    {
        EcommerceOrder::query()->create([
            'order_number' => 'T-'.uniqid(), 'sales_channel' => 'admin', 'customer_id' => $customer?->id,
            'customer_name' => 'Buyer', 'customer_phone' => $phone, 'currency' => 'USD', 'subtotal' => 100, 'grand_total' => 100,
            'order_status' => $status, 'payment_status' => 'unpaid', 'payment_method' => 'cash',
            'metadata' => $cod ? ['cod' => ['fee' => 0, 'advance' => 0]] : [], 'placed_at' => now(),
        ]);
    }

    private function customer(): Customer
    {
        return Customer::query()->create(['customer_code' => 'C-'.uniqid(), 'name' => 'Regular', 'email' => uniqid().'@example.test', 'phone' => '01900000000', 'status' => 'active']);
    }

    private function product(string $title, array $attributes = []): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'title' => $title, 'slug' => str($title)->slug().'-'.uniqid(), 'short_description' => $title,
            'product_type' => 'physical', 'shipping_type' => 'zone', 'regular_price' => 100, 'weight' => 0.5,
            'stock' => 100, 'status' => 'published', 'visibility' => 'public',
            ...$attributes,
        ]);
    }

    private function seller(string $name): Seller
    {
        $user = User::factory()->create(['user_type' => 'vendor', 'status' => 'active']);

        return Seller::query()->create([
            'user_id' => $user->id, 'display_name' => $name, 'slug' => str($name)->slug()->toString(),
            'contact_email' => $user->email, 'status' => 'active',
        ]);
    }

    private function startCheckout(EcommerceProduct $product, int $quantity = 1): array
    {
        $checkout = $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'buy_now', 'product_id' => $product->id, 'quantity' => $quantity,
        ])->assertCreated();
        $headers = ['X-Checkout-Token' => $checkout->json('data.checkout_token')];
        $this->patchJson('/api/v1/ecommerce/checkout/area', ['location_id' => $this->city->id], $headers)->assertOk();

        return $headers;
    }

    private function checkoutSession(array $headers, ?string $method = null): TestResponse
    {
        return $this->getJson('/api/v1/ecommerce/checkout'.($method ? "?payment_method={$method}" : ''), $headers)->assertOk();
    }

    private function placeOrder(array $headers, float $total, array $data = []): TestResponse
    {
        return $this->postJson('/api/v1/ecommerce/checkout/place-order', [
            'expected_grand_total' => $total,
            'contact' => ['name' => 'Buyer', 'phone' => '01700000000'],
            'shipping_address' => ['address' => 'Road 1', 'location_id' => $this->city->id],
            'payment_method' => 'cash',
            ...$data,
        ], $headers);
    }
}
