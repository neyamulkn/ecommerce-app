<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\PaymentMethod;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Laravel\Sanctum\Sanctum;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerOrder;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'MultiVendor', 'OffersPromotions')]
class OffersPromotionsSellerParticipationApiTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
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

        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(MultiVendorServiceProvider::class);
        $this->app->register(OffersPromotionsServiceProvider::class);

        Route::middleware('api')
            ->prefix('api/v1')
            ->group(base_path('Modules/OffersPromotions/Routes/api.php'));
        Route::middleware('api')
            ->prefix('api/v1')
            ->group(base_path('Modules/Ecommerce/Routes/api.php'));
        Route::middleware(['api', EnsureFrontendRequestsAreStateful::class, 'auth:sanctum'])
            ->prefix('api/v1/admin')
            ->group(base_path('Modules/OffersPromotions/Routes/admin_api.php'));
        Route::middleware(['api', EnsureFrontendRequestsAreStateful::class, 'auth:sanctum'])
            ->prefix('api/v1/admin')
            ->group(base_path('Modules/Ecommerce/Routes/admin_api.php'));
    }

    public function test_seller_submission_review_resubmission_and_storefront_flow_works_through_http(): void
    {
        [$sellerUser, $seller] = $this->seller('HTTP Lifecycle Seller');
        [, $otherSeller] = $this->seller('Other HTTP Seller');
        $product = $this->product($seller, 'Seller HTTP product');
        $otherProduct = $this->product($otherSeller, 'Other seller HTTP product');
        $offer = $this->offer();
        $sellerEndpoint = "/api/v1/seller/offers-promotions/marketplace/{$offer->id}/items";

        $this->postJson($sellerEndpoint, $this->submission($product, 80))
            ->assertUnauthorized();

        $this->actingAs($sellerUser, 'seller');
        $this->postJson($sellerEndpoint, $this->submission($otherProduct, 80))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('product_id');

        $submitResponse = $this->postJson($sellerEndpoint, $this->submission($product, 80))
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.offer_price', '80.00');
        $itemId = (int) $submitResponse->json('data.id');

        $admin = $this->superAdmin();
        Sanctum::actingAs($admin);
        $adminEndpoint = "/api/v1/admin/offers-promotions/offers/{$offer->id}/items/{$itemId}/status";
        $this->patchJson($adminEndpoint, [
            'status' => 'rejected',
            'rejection_reason' => 'Set a stronger campaign price.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'Set a stronger campaign price.');

        $this->assertSame('active', $offer->refresh()->status);

        $this->actingAs($sellerUser, 'seller');
        $this->postJson($sellerEndpoint, $this->submission($product, 75))
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.rejection_reason', null)
            ->assertJsonPath('data.offer_price', '75.00');

        Sanctum::actingAs($admin);
        $this->patchJson($adminEndpoint, ['status' => 'approved'])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.offer_price', '75.00');

        $this->assertDatabaseHas('offer_items', [
            'id' => $itemId,
            'offer_id' => $offer->id,
            'product_id' => $product->id,
            'seller_id' => $seller->id,
            'status' => 'approved',
            'offer_price' => 75,
            'rejection_reason' => null,
        ]);

        $customerUser = User::factory()->create(['status' => 'active']);
        Customer::query()->create([
            'customer_code' => 'HTTP-OFFER-CUSTOMER',
            'customer_type' => 'individual',
            'name' => 'HTTP Offer Customer',
            'email' => 'http-offer-customer@example.test',
            'portal_user_id' => $customerUser->id,
            'portal_enabled' => true,
            'status' => 'active',
        ]);
        Sanctum::actingAs($customerUser);

        $this->getJson("/api/v1/offers/{$offer->slug}/items?limit=8")
            ->assertOk()
            ->assertJsonPath('data.offer.login_required', false)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.id', $product->id)
            ->assertJsonPath('data.items.0.pricing.unit_price', '75.00')
            ->assertJsonPath('data.items.0.pricing.source', 'offer')
            ->assertJsonPath('data.items.0.offer.item_id', $itemId);
    }

    public function test_checkout_consumes_offer_quantity_idempotently_and_cancellation_releases_it(): void
    {
        [, $seller] = $this->seller('Checkout Lifecycle Seller');
        $product = $this->product($seller, 'Checkout offer product');
        $offer = $this->offer();
        $item = $offer->items()->create([
            'product_id' => $product->id,
            'seller_id' => $seller->id,
            'variant_key' => 0,
            'status' => 'approved',
            'offer_price' => 75,
            'offer_quantity' => 2,
            'per_customer_limit' => 2,
            'approved_at' => now(),
        ]);
        $this->cashPaymentMethod();

        [$customerUser, $customer] = $this->customer('Checkout Lifecycle Customer');
        Sanctum::actingAs($customerUser);
        $checkout = $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'buy_now',
            'product_id' => $product->id,
            'quantity' => 2,
        ])->assertCreated()
            ->assertJsonPath('data.session.items.0.unit_price', '75.00')
            ->assertJsonPath('data.session.items.0.pricing_source', 'offer')
            ->assertJsonPath('data.session.subtotal', '150.00')
            ->assertJsonPath('data.session.can_place_order', true);
        $checkoutToken = $checkout->json('data.checkout_token');

        $placePayload = [
            'expected_grand_total' => 150,
            'contact' => [
                'name' => $customer->name,
                'email' => $customer->email,
            ],
            'shipping_address' => [
                'address' => '1 Offer Street',
                'city' => 'Dhaka',
                'country' => 'Bangladesh',
            ],
            'billing_same_as_shipping' => true,
            'apply_store_credit' => false,
            'payment_method' => 'cash',
        ];
        $placed = $this->withHeader('X-Checkout-Token', $checkoutToken)
            ->postJson('/api/v1/ecommerce/checkout/place-order', $placePayload)
            ->assertCreated()
            ->assertJsonPath('data.order.grand_total', '150.00');
        $orderId = (int) $placed->json('data.order.id');
        $order = EcommerceOrder::query()->with('items')->findOrFail($orderId);
        $orderItem = $order->items->sole();

        $this->assertSame(75.0, (float) $orderItem->unit_price);
        $this->assertSame('offer', $orderItem->pricing_source);
        $this->assertSame($offer->id, $orderItem->pricing_rule_id);
        $this->assertSame($item->id, (int) data_get($orderItem->pricing_snapshot, 'offer.item_id'));
        $this->assertDatabaseHas('offer_usages', [
            'offer_id' => $offer->id,
            'customer_id' => $customer->id,
            'source_id' => $order->id,
            'quantity' => 2,
            'released_at' => null,
        ]);
        $this->assertDatabaseHas('offer_item_usages', [
            'offer_item_id' => $item->id,
            'order_item_id' => $orderItem->id,
            'quantity' => 2,
            'released_at' => null,
        ]);

        $this->withHeader('X-Checkout-Token', $checkoutToken)
            ->postJson('/api/v1/ecommerce/checkout/place-order', $placePayload)
            ->assertCreated()
            ->assertJsonPath('data.order.id', $order->id);
        $this->assertSame(1, DB::table('offer_usages')->where('source_id', $order->id)->count());
        $this->assertSame(1, DB::table('offer_item_usages')->where('order_item_id', $orderItem->id)->count());

        $this->postJson("/api/v1/customer/ecommerce/orders/{$order->id}/cancel-items", [
            'reason' => 'Customer needs one less item.',
            'items' => [[
                'order_item_id' => $orderItem->id,
                'quantity' => 1,
            ]],
        ])->assertOk()
            ->assertJsonPath('data.order_status', 'pending')
            ->assertJsonPath('data.items.0.cancelled_quantity', 1)
            ->assertJsonPath('data.items.0.active_quantity', 1);
        $this->assertSame(1, (int) DB::table('offer_usages')->where('source_id', $order->id)->value('quantity'));
        $this->assertNull(DB::table('offer_usages')->where('source_id', $order->id)->value('released_at'));
        $this->assertSame(1, (int) DB::table('offer_item_usages')->where('order_item_id', $orderItem->id)->value('quantity'));

        $this->postJson("/api/v1/customer/ecommerce/orders/{$order->id}/cancel", [
            'reason' => 'Customer changed their mind.',
        ])->assertOk()
            ->assertJsonPath('data.order_status', 'cancelled');
        $this->assertNotNull(DB::table('offer_usages')->where('source_id', $order->id)->value('released_at'));
        $this->assertNotNull(DB::table('offer_item_usages')->where('order_item_id', $orderItem->id)->value('released_at'));

        $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'buy_now',
            'product_id' => $product->id,
            'quantity' => 2,
        ])->assertCreated()
            ->assertJsonPath('data.session.items.0.unit_price', '75.00')
            ->assertJsonPath('data.session.items.0.pricing_source', 'offer');
    }

    public function test_multi_seller_order_splits_commission_and_releases_only_the_cancelled_offer_item(): void
    {
        [, $firstSeller] = $this->seller('First Split Seller');
        [, $secondSeller] = $this->seller('Second Split Seller');
        $firstProduct = $this->product($firstSeller, 'First split offer product');
        $secondProduct = $this->product($secondSeller, 'Second split offer product');
        $offer = $this->offer();
        $firstOfferItem = $offer->items()->create([
            'product_id' => $firstProduct->id,
            'seller_id' => $firstSeller->id,
            'variant_key' => 0,
            'status' => 'approved',
            'offer_price' => 80,
            'offer_quantity' => 1,
            'per_customer_limit' => 1,
            'approved_at' => now(),
        ]);
        $secondOfferItem = $offer->items()->create([
            'product_id' => $secondProduct->id,
            'seller_id' => $secondSeller->id,
            'variant_key' => 0,
            'status' => 'approved',
            'offer_price' => 70,
            'offer_quantity' => 1,
            'per_customer_limit' => 1,
            'approved_at' => now(),
        ]);
        $this->cashPaymentMethod();

        [$customerUser, $customer] = $this->customer('Multi Seller Offer Customer');
        Sanctum::actingAs($customerUser);
        $firstCart = $this->postJson('/api/v1/ecommerce/cart/items', [
            'product_id' => $firstProduct->id,
            'quantity' => 1,
        ])->assertOk()
            ->assertJsonPath('data.cart.items.0.unit_price', '80.00')
            ->assertJsonPath('data.cart.items.0.pricing_source', 'offer');
        $cartToken = $firstCart->json('data.cart_token');
        $cart = $this->withHeader('X-Cart-Token', $cartToken)
            ->postJson('/api/v1/ecommerce/cart/items', [
                'product_id' => $secondProduct->id,
                'quantity' => 1,
            ])->assertOk()
            ->assertJsonPath('data.cart.subtotal', '150.00')
            ->assertJsonPath('data.cart.items_count', 2);
        $cartItemIds = collect($cart->json('data.cart.items'))->pluck('id')->all();

        $checkout = $this->withHeader('X-Cart-Token', $cartToken)
            ->postJson('/api/v1/ecommerce/checkout', [
                'source' => 'cart',
                'cart_item_ids' => $cartItemIds,
            ])->assertCreated()
            ->assertJsonPath('data.session.subtotal', '150.00')
            ->assertJsonPath('data.session.can_place_order', true);
        $checkoutToken = $checkout->json('data.checkout_token');
        $placed = $this->withHeader('X-Checkout-Token', $checkoutToken)
            ->postJson('/api/v1/ecommerce/checkout/place-order', [
                'expected_grand_total' => 150,
                'contact' => ['name' => $customer->name, 'email' => $customer->email],
                'shipping_address' => [
                    'address' => '2 Multi Seller Street',
                    'city' => 'Dhaka',
                    'country' => 'Bangladesh',
                ],
                'billing_same_as_shipping' => true,
                'apply_store_credit' => false,
                'payment_method' => 'cash',
            ])->assertCreated()
            ->assertJsonPath('data.order.grand_total', '150.00');
        $order = EcommerceOrder::query()->with('items')->findOrFail((int) $placed->json('data.order.id'));
        $orderItems = $order->items->keyBy('product_id');
        $firstOrderItem = $orderItems->get($firstProduct->id);
        $secondOrderItem = $orderItems->get($secondProduct->id);

        $this->assertDatabaseCount('seller_orders', 2);
        $firstSellerOrder = SellerOrder::query()->where('order_id', $order->id)
            ->where('seller_id', $firstSeller->id)->firstOrFail();
        $secondSellerOrder = SellerOrder::query()->where('order_id', $order->id)
            ->where('seller_id', $secondSeller->id)->firstOrFail();
        $this->assertSame($firstSellerOrder->id, $firstOrderItem->seller_order_id);
        $this->assertSame($secondSellerOrder->id, $secondOrderItem->seller_order_id);
        $this->assertSame(80.0, (float) $firstSellerOrder->grand_total);
        $this->assertSame(8.0, (float) $firstSellerOrder->commission_total);
        $this->assertSame(72.0, (float) $firstSellerOrder->seller_net_total);
        $this->assertSame(70.0, (float) $secondSellerOrder->grand_total);
        $this->assertSame(7.0, (float) $secondSellerOrder->commission_total);
        $this->assertSame(63.0, (float) $secondSellerOrder->seller_net_total);
        $this->assertDatabaseHas('offer_usages', [
            'offer_id' => $offer->id,
            'source_id' => $order->id,
            'quantity' => 2,
            'released_at' => null,
        ]);
        $this->assertDatabaseHas('offer_item_usages', [
            'offer_item_id' => $firstOfferItem->id,
            'order_item_id' => $firstOrderItem->id,
            'quantity' => 1,
            'released_at' => null,
        ]);
        $this->assertDatabaseHas('offer_item_usages', [
            'offer_item_id' => $secondOfferItem->id,
            'order_item_id' => $secondOrderItem->id,
            'quantity' => 1,
            'released_at' => null,
        ]);

        Sanctum::actingAs($this->superAdmin());
        $this->postJson("/api/v1/admin/ecommerce/orders/{$order->id}/cancel-items", [
            'reason' => 'Cancel only the first seller item.',
            'items' => [[
                'order_item_id' => $firstOrderItem->id,
                'quantity' => 1,
            ]],
        ])->assertOk()
            ->assertJsonPath('data.order_status', $order->order_status);

        $firstSellerOrder->refresh();
        $secondSellerOrder->refresh();
        $this->assertSame('cancelled', $firstSellerOrder->status);
        $this->assertSame(0, $firstSellerOrder->item_count);
        $this->assertSame(0, $firstSellerOrder->quantity_total);
        $this->assertSame(0.0, (float) $firstSellerOrder->grand_total);
        $this->assertSame(0.0, (float) $firstSellerOrder->commission_total);
        $this->assertSame(0.0, (float) $firstSellerOrder->seller_net_total);
        $this->assertSame($order->order_status, $secondSellerOrder->status);
        $this->assertSame(1, $secondSellerOrder->quantity_total);
        $this->assertSame(70.0, (float) $secondSellerOrder->grand_total);
        $this->assertSame(7.0, (float) $secondSellerOrder->commission_total);
        $this->assertSame(63.0, (float) $secondSellerOrder->seller_net_total);

        $this->assertDatabaseHas('offer_usages', [
            'offer_id' => $offer->id,
            'source_id' => $order->id,
            'quantity' => 1,
            'released_at' => null,
        ]);
        $this->assertNotNull(DB::table('offer_item_usages')
            ->where('order_item_id', $firstOrderItem->id)->value('released_at'));
        $this->assertNull(DB::table('offer_item_usages')
            ->where('order_item_id', $secondOrderItem->id)->value('released_at'));

        Sanctum::actingAs($customerUser);
        $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'buy_now',
            'product_id' => $firstProduct->id,
            'quantity' => 1,
        ])->assertCreated()
            ->assertJsonPath('data.session.items.0.unit_price', '80.00')
            ->assertJsonPath('data.session.items.0.pricing_source', 'offer');
    }

    public function test_changed_offer_price_requires_customer_to_confirm_the_refreshed_checkout_total(): void
    {
        [, $seller] = $this->seller('Price Refresh Seller');
        $product = $this->product($seller, 'Price refresh product');
        $offer = $this->offer();
        $offer->items()->create([
            'product_id' => $product->id,
            'seller_id' => $seller->id,
            'variant_key' => 0,
            'status' => 'approved',
            'offer_price' => 75,
            'offer_quantity' => 5,
            'approved_at' => now(),
        ]);
        $this->cashPaymentMethod();

        [$customerUser, $customer] = $this->customer('Price Refresh Customer');
        Sanctum::actingAs($customerUser);
        $checkout = $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'buy_now',
            'product_id' => $product->id,
            'quantity' => 1,
        ])->assertCreated()
            ->assertJsonPath('data.session.items.0.unit_price', '75.00')
            ->assertJsonPath('data.session.grand_total', '75.00');
        $checkoutToken = $checkout->json('data.checkout_token');

        $offer->update(['status' => 'paused']);
        $placePayload = [
            'expected_grand_total' => 75,
            'contact' => ['name' => $customer->name, 'email' => $customer->email],
            'shipping_address' => [
                'address' => '3 Price Refresh Street',
                'city' => 'Dhaka',
                'country' => 'Bangladesh',
            ],
            'billing_same_as_shipping' => true,
            'apply_store_credit' => false,
            'payment_method' => 'cash',
        ];

        $this->withHeader('X-Checkout-Token', $checkoutToken)
            ->postJson('/api/v1/ecommerce/checkout/place-order', $placePayload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('pricing');
        $this->assertDatabaseCount('ecommerce_orders', 0);

        $this->withHeader('X-Checkout-Token', $checkoutToken)
            ->getJson('/api/v1/ecommerce/checkout?payment_method=cash')
            ->assertOk()
            ->assertJsonPath('data.session.items.0.unit_price', '100.00')
            ->assertJsonPath('data.session.items.0.pricing_source', 'standard')
            ->assertJsonPath('data.session.grand_total', '100.00');

        $placed = $this->withHeader('X-Checkout-Token', $checkoutToken)
            ->postJson('/api/v1/ecommerce/checkout/place-order', [
                ...$placePayload,
                'expected_grand_total' => 100,
            ])->assertCreated()
            ->assertJsonPath('data.order.grand_total', '100.00');
        $order = EcommerceOrder::query()->with('items')->findOrFail((int) $placed->json('data.order.id'));

        $this->assertSame(100.0, (float) $order->items->sole()->unit_price);
        $this->assertSame('standard', $order->items->sole()->pricing_source);
        $this->assertDatabaseMissing('offer_usages', [
            'offer_id' => $offer->id,
            'source_id' => $order->id,
        ]);
    }

    private function seller(string $name): array
    {
        $user = User::factory()->create([
            'name' => $name,
            'user_type' => 'vendor',
            'status' => 'active',
        ]);
        $seller = Seller::query()->create([
            'user_id' => $user->id,
            'display_name' => $name,
            'slug' => str($name)->slug().'-'.uniqid(),
            'contact_email' => $user->email,
            'status' => 'active',
        ]);

        return [$user, $seller];
    }

    private function product(Seller $seller, string $title): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'seller_id' => $seller->id,
            'title' => $title,
            'slug' => str($title)->slug().'-'.uniqid(),
            'short_description' => 'Seller participation HTTP test product.',
            'product_type' => 'physical',
            'regular_price' => 100,
            'sku' => 'HTTP-OFFER-'.uniqid(),
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ]);
    }

    private function customer(string $name): array
    {
        $user = User::factory()->create([
            'name' => $name,
            'user_type' => 'customer',
            'status' => 'active',
        ]);
        $customer = Customer::query()->create([
            'customer_code' => 'OFFER-CUSTOMER-'.uniqid(),
            'customer_type' => 'individual',
            'name' => $name,
            'email' => $user->email,
            'portal_user_id' => $user->id,
            'portal_enabled' => true,
            'status' => 'active',
        ]);

        return [$user, $customer];
    }

    private function cashPaymentMethod(): void
    {
        PaymentMethod::query()->create([
            'key' => 'cash',
            'name' => 'Cash',
            'direction' => 'both',
            'is_system' => true,
            'is_active' => true,
            'is_checkout_enabled' => true,
            'sort_order' => 1,
            'configuration' => ['type' => 'cash'],
        ]);
        EcommerceSettingsService::forgetSharedCache();
    }

    private function offer(): Offer
    {
        return Offer::query()->create([
            'name' => 'Seller participation HTTP offer',
            'slug' => 'seller-participation-http-offer-'.uniqid(),
            'benefit_type' => 'price_range',
            'sale_mode' => 'standard',
            'status' => 'active',
            'discount_type' => 'percentage',
            'discount_value' => 0,
            'pricing_mode' => 'price_range',
            'minimum_offer_price' => 70,
            'maximum_offer_price' => 90,
            'participation_required' => true,
            'seller_participation' => true,
            'approval_required' => true,
            'minimum_purchase' => 0,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'priority' => 10,
            'allow_coupons' => false,
            'product_scope' => 'all',
            'customer_scope' => 'everyone',
            'settings' => ['seller_participation_mode' => 'open'],
        ]);
    }

    private function submission(EcommerceProduct $product, float $price): array
    {
        return [
            'product_id' => $product->id,
            'offer_price' => $price,
            'offer_quantity' => 10,
            'per_customer_limit' => 2,
        ];
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create(['status' => 'active']);
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $user->roles()->attach($role);

        return $user;
    }
}
