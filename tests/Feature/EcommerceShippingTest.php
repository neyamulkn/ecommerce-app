<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\PaymentMethod;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceShippingZone;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceAdminOrderService;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;
use Modules\Ecommerce\Services\EcommerceShipmentService;
use Modules\Ecommerce\Services\EcommerceShippingZoneService;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerLedgerEntry;
use Modules\MultiVendor\Models\SellerOrder;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Modules\MultiVendor\Services\SellerLedgerService;
use Modules\MultiVendor\Services\SellerPortalSettings;
use Modules\MultiVendor\Services\SellerShippingRateService;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce', 'MultiVendor')]
class EcommerceShippingTest extends TestCase
{
    use RefreshDatabase;

    private Location $country;

    private Location $dhaka;

    private Location $dhakaCity;

    private Location $sylhet;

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

        PaymentMethod::query()->updateOrCreate(['key' => 'cash'], [
            'name' => 'Cash', 'direction' => 'receive', 'is_active' => true, 'is_checkout_enabled' => true,
            'configuration' => ['type' => 'cash'],
        ]);

        $this->country = $this->location('Bangladesh', 'country', null);
        $this->dhaka = $this->location('Dhaka', 'district', $this->country);
        $this->dhakaCity = $this->location('Dhaka City', 'city', $this->dhaka);
        $this->sylhet = $this->location('Sylhet', 'district', $this->country);
    }

    public function test_the_closest_zone_prices_the_parcel_by_weight_and_size(): void
    {
        $this->zones();
        $light = $this->product('Phone case', ['weight' => 0.4]);
        $big = $this->product('Pillow', ['weight' => 1, 'length' => 50, 'width' => 40, 'height' => 20]);

        // 0.4 kg fits in the first kg; three cases (1.2 kg) start a second one.
        $this->assertCharge('60.00', $light, 1, $this->dhakaCity);
        $this->assertCharge('75.00', $light, 3, $this->dhakaCity);
        $this->assertCharge('100.00', $light, 1, $this->dhaka);
        // Sylhet is not listed by itself, so the country's zone applies.
        $this->assertCharge('130.00', $light, 1, $this->sylhet);
        // 50 × 40 × 20 cm counts as 8 kg although it weighs 1 kg.
        $this->assertCharge((string) number_format(60 + 7 * 15, 2, '.', ''), $big, 1, $this->dhakaCity);
    }

    public function test_free_and_fixed_products_and_the_zone_threshold(): void
    {
        $this->zones(['free_over' => 1000]);

        $this->assertCharge('0.00', $this->product('Free', ['shipping_type' => 'free']), 1, $this->dhakaCity);
        $this->assertCharge('500.00', $this->product('Sofa', ['shipping_type' => 'flat', 'shipping_cost' => 500]), 1, $this->dhakaCity);
        $this->assertCharge('60.00', $this->product('Below', ['regular_price' => 999]), 1, $this->dhakaCity);
        $this->assertCharge('0.00', $this->product('Above', ['regular_price' => 1000]), 1, $this->dhakaCity);
    }

    public function test_without_zones_every_product_keeps_its_own_charge(): void
    {
        $product = $this->product('Lamp', ['shipping_type' => 'zone', 'shipping_cost' => 12.5]);

        $this->getJson('/api/v1/ecommerce/shipping/areas')->assertOk()->assertJsonPath('data.countries', []);
        $this->quote($product, 1, null)
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.total', '12.50');
    }

    public function test_areas_list_only_places_that_are_delivered_to(): void
    {
        $this->location('India', 'country', null);
        $city = $this->zone('City', 60, 15, [$this->dhakaCity]);

        $areas = $this->getJson('/api/v1/ecommerce/shipping/areas')->assertOk()->json('data.countries');
        $this->assertSame(['Bangladesh'], array_column($areas, 'name'));
        $this->assertSame(['Dhaka City'], array_column($areas[0]['areas'], 'name'));

        app(EcommerceShippingZoneService::class)->save($city, ['is_fallback' => true, 'location_ids' => [$this->dhakaCity->id]]);
        $areas = $this->getJson('/api/v1/ecommerce/shipping/areas')->json('data.countries');
        $this->assertSame(['Bangladesh', 'India'], array_column($areas, 'name'));
        $this->assertSame([true], array_values(array_filter(array_column($areas[0]['areas'], 'has_areas'))));
    }

    public function test_a_location_belongs_to_one_zone_only(): void
    {
        $this->zones();

        $this->expectException(ValidationException::class);
        $this->zone('Second city zone', 10, 0, [$this->dhakaCity]);
    }

    public function test_checkout_needs_an_area_and_charges_for_the_one_sent_with_the_order(): void
    {
        $this->zones();
        $headers = $this->startCheckout([[$this->product('Book'), 1]]);

        $this->getJson('/api/v1/ecommerce/checkout', $headers)
            ->assertJsonPath('data.session.delivery.status', 'needs_area')
            ->assertJsonPath('data.session.grand_total', '100.00');
        $this->placeOrder($headers, 100, ['address' => 'Road 1'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('shipping_address.location_id');

        $this->patchJson('/api/v1/ecommerce/checkout/area', ['location_id' => $this->dhakaCity->id], $headers)
            ->assertOk()
            ->assertJsonPath('data.session.shipping_total', '60.00')
            ->assertJsonPath('data.session.delivery.min_days', 1);

        // Agreeing to the city price and then sending another area is caught.
        $this->placeOrder($headers, 160, ['address' => 'Road 1', 'location_id' => $this->sylhet->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('pricing');

        $this->placeOrder($headers, 160, ['address' => 'Road 1', 'location_id' => $this->dhakaCity->id])->assertCreated();
        $order = EcommerceOrder::query()->firstOrFail();
        $this->assertEquals(60, $order->shipping_total);
        $this->assertSame('Dhaka City', $order->shipping_address['area']);
        $this->assertSame('Dhaka', $order->shipping_address['state']);
        $this->assertSame('Bangladesh', $order->shipping_address['country']);
        $this->assertEquals(60, $order->items->first()->shipping_total);
    }

    public function test_each_seller_ships_its_own_parcel_at_its_own_rate(): void
    {
        [$city] = $this->zones();
        [$sellerA, $sellerB] = [$this->seller('Shop A'), $this->seller('Shop B')];
        $this->marketplace(['shipping_charge_mode' => 'seller_rates']);
        app(SellerShippingRateService::class)->save($sellerB, [[
            'zone_id' => $city->id, 'use_store_rate' => false,
            'base_charge' => 40, 'included_weight' => 2, 'extra_charge' => 5,
        ]]);
        $lines = [
            [$this->product('A', ['seller_id' => $sellerA->id]), 1],
            [$this->product('B', ['seller_id' => $sellerB->id]), 1],
            [$this->product('Store'), 1],
        ];

        // 60 (shop A, store rate) + 40 (shop B, own rate) + 60 (the store's own parcel)
        $this->chooseCity($this->startCheckout($lines))
            ->assertJsonPath('data.session.shipping_total', '160.00')
            ->assertJsonCount(3, 'data.session.delivery.parcels');

        $this->marketplace(['shipping_charge_mode' => 'seller']);
        $this->chooseCity($this->startCheckout($lines))->assertJsonPath('data.session.shipping_total', '180.00');

        $this->marketplace(['shipping_charge_mode' => 'order']);
        // One parcel of three half-kilo products: 1.5 kg starts a second kilogram.
        $this->chooseCity($this->startCheckout($lines))->assertJsonPath('data.session.shipping_total', '75.00');
    }

    public function test_sellers_are_paid_delivery_once_and_a_cancelled_parcel_is_refunded(): void
    {
        $this->zones();
        [$sellerA, $sellerB] = [$this->seller('Shop A'), $this->seller('Shop B')];
        $this->marketplace(['shipping_charge_mode' => 'seller', 'pay_shipping_to_sellers' => true]);
        $headers = $this->startCheckout([
            [$this->product('A', ['seller_id' => $sellerA->id]), 1],
            [$this->product('B', ['seller_id' => $sellerB->id]), 1],
        ]);
        $this->placeOrder($headers, 320, ['address' => 'Road 1', 'location_id' => $this->dhakaCity->id])->assertCreated();
        $order = EcommerceOrder::query()->with('items')->firstOrFail();
        $this->assertSame(['60.00', '60.00'], SellerOrder::query()->orderBy('seller_id')->pluck('shipping_earning')->all());

        $itemB = $order->items->firstWhere('seller_id', $sellerB->id);
        app(EcommerceOrderItemCancellationService::class)->cancel(
            $order,
            ['items' => [['order_item_id' => $itemB->id, 'quantity' => 1]], 'reason' => 'Out of stock'],
            null,
        );
        $order->refresh();
        $this->assertEquals(60, $order->shipping_total);
        $this->assertEquals(160, $order->grand_total);
        $this->assertSame('0.00', SellerOrder::query()->where('seller_id', $sellerB->id)->value('shipping_earning'));

        $itemA = $order->items()->where('seller_id', $sellerA->id)->firstOrFail();
        // The same steps staff take on the order page.
        $shipments = app(EcommerceShipmentService::class);
        app(EcommerceOrderLifecycleService::class)->transition($order, 'confirmed', null);
        $shipments->create($order->refresh(), ['status' => 'shipped', 'items' => [['order_item_id' => $itemA->id, 'quantity' => 1]]], null);
        $shipment = $order->shipments()->firstOrFail();
        $shipments->updateStatus($order, $shipment, 'delivered', null);
        $this->assertSame(1, SellerLedgerEntry::query()->where('entry_type', 'sale_earning')->count());
        app(SellerLedgerService::class)->recordDeliveredShipment($shipment->fresh());
        $this->assertSame(1, SellerLedgerEntry::query()->where('entry_type', 'sale_earning')->count());
        $entry = SellerLedgerEntry::query()->where('entry_type', 'shipping_earning')->sole();
        $this->assertSame($sellerA->id, (int) $entry->seller_id);
        $this->assertSame(60.0, (float) $entry->amount);
    }

    public function test_staff_see_the_zone_rate_of_the_address_but_keep_their_own_amount(): void
    {
        $this->zones();
        $quote = fn (?array $address): array => app(EcommerceAdminOrderService::class)->quote(Request::create('/'), [
            'customer_mode' => 'walk_in', 'shipping_address' => $address,
            'items' => [['product_id' => $this->product('Lamp')->id, 'variant_id' => null, 'quantity' => 1]],
            'discount_type' => 'fixed', 'discount_value' => 0, 'shipping_total' => 20,
        ]);

        $sylhet = $quote(['city' => 'Sylhet', 'country' => 'Bangladesh']);
        $this->assertEquals(130, $sylhet['suggested_shipping']);
        $this->assertEquals(20, $sylhet['shipping_total']);
        $this->assertNull($quote(null)['suggested_shipping']);
    }

    /** @return array{0: EcommerceShippingZone, 1: EcommerceShippingZone, 2: EcommerceShippingZone} */
    private function zones(array $cityRate = []): array
    {
        return [
            $this->zone('Inside Dhaka', 60, 15, [$this->dhakaCity], $cityRate),
            $this->zone('Around Dhaka', 100, 20, [$this->dhaka]),
            $this->zone('Outside Dhaka', 130, 25, [$this->country]),
        ];
    }

    private function zone(string $name, float $base, float $extra, array $locations, array $rate = []): EcommerceShippingZone
    {
        return app(EcommerceShippingZoneService::class)->save(new EcommerceShippingZone, [
            'name' => $name, 'base_charge' => $base, 'included_weight' => 1, 'extra_charge' => $extra,
            'min_days' => 1, 'max_days' => 3, 'is_fallback' => false, 'is_active' => true,
            'location_ids' => array_map(fn (Location $location): int => $location->id, $locations),
            ...$rate,
        ])->refresh();
    }

    private function location(string $name, string $type, ?Location $parent): Location
    {
        return Location::query()->create([
            'parent_id' => $parent?->id, 'type' => $type, 'name' => $name, 'slug' => str($name)->slug().'-'.$type, 'status' => true,
        ]);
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

    private function marketplace(array $settings): void
    {
        $portal = app(SellerPortalSettings::class);
        $portal->update([...$portal->all(), ...$settings]);
    }

    private function quote(EcommerceProduct $product, int $quantity, ?Location $area): TestResponse
    {
        return $this->postJson('/api/v1/ecommerce/shipping/quote', [
            'product_id' => $product->id, 'quantity' => $quantity, 'location_id' => $area?->id,
        ])->assertOk();
    }

    private function assertCharge(string $expected, EcommerceProduct $product, int $quantity, Location $area): void
    {
        $this->quote($product, $quantity, $area)->assertJsonPath('data.total', $expected);
    }

    /** @param array<int, array{0: EcommerceProduct, 1: int}> $lines */
    private function startCheckout(array $lines): array
    {
        $cartHeaders = [];
        foreach ($lines as [$product, $quantity]) {
            $cart = $this->postJson('/api/v1/ecommerce/cart/items', ['product_id' => $product->id, 'quantity' => $quantity], $cartHeaders)->assertOk();
            $cartHeaders = ['X-Cart-Token' => $cart->json('data.cart_token') ?: $cartHeaders['X-Cart-Token']];
        }
        $checkout = $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'cart', 'cart_item_ids' => array_column($cart->json('data.cart.items'), 'id'),
        ], $cartHeaders)->assertCreated();

        return ['X-Checkout-Token' => $checkout->json('data.checkout_token')];
    }

    private function chooseCity(array $headers): TestResponse
    {
        return $this->patchJson('/api/v1/ecommerce/checkout/area', ['location_id' => $this->dhakaCity->id], $headers)->assertOk();
    }

    private function placeOrder(array $headers, float $total, array $address): TestResponse
    {
        return $this->postJson('/api/v1/ecommerce/checkout/place-order', [
            'expected_grand_total' => $total,
            'contact' => ['name' => 'Buyer', 'phone' => '01700000000'],
            'shipping_address' => $address,
            'payment_method' => 'cash',
        ], $headers);
    }
}
