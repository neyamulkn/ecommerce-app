<?php

namespace Tests\Feature;

use App\Models\PaymentMethod;
use App\Models\Role;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceBundleService;
use Modules\Ecommerce\Services\EcommerceCheckoutService;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\Ecommerce\Services\EcommerceOrderNotifier;
use Modules\Ecommerce\Services\EcommercePriceResolver;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\Ecommerce\Services\EcommerceStorefrontService;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerOrder;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'MultiVendor')]
class EcommerceBundleLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        foreach (['Ecommerce', 'MultiVendor'] as $module) {
            $this->artisan('migrate', ['--path' => "Modules/{$module}/Database/Migrations", '--force' => true])->assertExitCode(0);
        }
        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(MultiVendorServiceProvider::class);
        $this->mock(PackageStatusService::class)->shouldReceive('isRuntimeAllowed')
            ->andReturnUsing(fn (string $slug): bool => in_array($slug, ['ecommerce', 'multi-vendor'], true));

        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/MultiVendor/Routes/api.php'));
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/Ecommerce/Routes/api.php'));
        Route::middleware(['api', 'auth:sanctum'])->prefix('api/v1/admin')->group(base_path('Modules/Ecommerce/Routes/admin_api.php'));
        Notification::fake();
        Mail::fake();
        $this->mock(EcommerceOrderNotifier::class)->shouldIgnoreMissing();
        EcommerceSettingsService::forgetSharedCache();
    }

    public function test_seller_submission_is_draft_admin_can_publish_and_seller_edit_requires_review_again(): void
    {
        $seller = $this->seller('First seller');
        $data = $this->definition($this->product($seller, 'Shampoo'), $this->product($seller, 'Conditioner'));
        $this->actingAs($seller->user, 'seller');
        $response = $this->postJson('/api/v1/seller/bundles', $data)->assertCreated()->assertJsonPath('data.status', 'draft');
        $id = $response->json('data.id');
        $this->assertDatabaseHas('ecommerce_products', ['id' => $id, 'seller_id' => $seller->id, 'product_structure' => 'bundle']);

        $admin = User::factory()->create(['status' => 'active']);
        $role = Role::create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]);
        $admin->roles()->attach($role);
        Sanctum::actingAs($admin);
        $this->putJson("/api/v1/admin/ecommerce/bundles/{$id}", $data)->assertOk()->assertJsonPath('data.status', 'published');

        $this->actingAs($seller->user, 'seller');
        $this->putJson("/api/v1/seller/bundles/{$id}", [...$data, 'title' => 'Revised seller bundle'])
            ->assertOk()->assertJsonPath('data.status', 'draft');
    }

    public function test_seller_cannot_select_or_access_another_sellers_bundle_components(): void
    {
        $seller = $this->seller('Owner seller');
        $other = $this->seller('Other seller');
        $ownA = $this->product($seller, 'Own shampoo');
        $ownB = $this->product($seller, 'Own conditioner');
        $foreign = $this->product($other, 'Foreign component');
        $otherBundle = app(EcommerceBundleService::class)->save($this->definition($foreign, $this->product($other, 'Other component')), sellerId: $other->id);

        $this->getJson('/api/v1/seller/bundles')->assertUnauthorized();
        $this->actingAs($seller->user, 'seller');
        $candidates = $this->getJson('/api/v1/seller/bundles/candidates')->assertOk()->json('data.items');
        $this->assertEqualsCanonicalizing([$ownA->id, $ownB->id], array_column($candidates, 'id'));
        $this->postJson('/api/v1/seller/bundles', $this->definition($ownA, $foreign))->assertUnprocessable()->assertJsonValidationErrors('items.1');
        $this->getJson("/api/v1/seller/bundles/{$otherBundle->id}")->assertNotFound();
        $this->putJson("/api/v1/seller/bundles/{$otherBundle->id}", $this->definition($ownA, $ownB))->assertNotFound();
        $this->getJson('/api/v1/seller/bundles/candidates?bundle_product_id='.$otherBundle->id)->assertNotFound();
    }

    public function test_checkout_and_partial_then_full_cancellation_restore_selected_component_stock_and_seller_totals(): void
    {
        $seller = $this->seller('Checkout seller');
        $a = $this->product($seller, 'Shampoo');
        $b = $this->product($seller, 'T-Shirt');
        $b->update(['product_structure' => 'variable', 'variation_attributes' => [['attributeId' => 1]]]);
        $variant = $b->variants()->create(['sku' => 'TSHIRT-M', 'combination' => [['attributeId' => 1, 'value' => ['id' => 1, 'name' => 'M']]], 'regular_price' => 100, 'stock' => 6, 'is_active' => true]);
        $definition = $this->definition($a, $b);
        $definition['items'][0]['quantity'] = 2;
        $definition['items'][1]['variant_policy'] = 'customer_choice';
        $bundle = app(EcommerceBundleService::class)->save($definition, sellerId: $seller->id);
        $componentId = $bundle->bundle->items->firstWhere('component_product_id', $b->id)->id;
        PaymentMethod::create(['key' => 'cash_on_delivery', 'name' => 'Cash on delivery', 'direction' => 'receive', 'is_active' => true, 'is_checkout_enabled' => true, 'configuration' => ['type' => 'cash']]);
        $request = Request::create('/api/v1/ecommerce/checkout', 'POST');
        $request->setUserResolver(fn () => null);
        $checkout = app(EcommerceCheckoutService::class);
        $session = $checkout->start($request, ['source' => 'direct', 'product_id' => $bundle->id, 'quantity' => 2, 'configuration' => ['bundle_variants' => [$componentId => $variant->id]]]);
        $request->headers->set('X-Checkout-Token', $session['checkout_token']);
        $placed = $checkout->place($request, ['expected_grand_total' => $session['session']['grand_total'], 'contact' => ['name' => 'Test customer', 'email' => 'bundle@example.test'], 'shipping_address' => ['address' => 'Test address'], 'billing_same_as_shipping' => true, 'payment_method' => 'cash_on_delivery']);
        $order = EcommerceOrder::findOrFail($placed['order']['id']);
        $item = $order->items()->sole();
        $this->assertSame($variant->id, data_get($item->pricing_snapshot, 'bundle.components.1.variant_id'));
        $this->assertSame(6, $a->fresh()->stock);
        $this->assertSame(4, $variant->fresh()->stock);
        $sellerOrder = SellerOrder::where('order_id', $order->id)->sole();
        $this->assertSame($seller->id, $sellerOrder->seller_id);
        $this->assertSame($order->id, $checkout->place($request, [])['order']['id']);
        $this->assertSame(6, $a->fresh()->stock);

        $editedDefinition = $definition;
        $editedDefinition['items'][0]['quantity'] = 1;
        $editedDefinition['pricing_value'] = 80;
        app(EcommerceBundleService::class)->save($editedDefinition, $bundle);
        $this->assertSame(2, data_get($item->fresh()->pricing_snapshot, 'bundle.components.0.quantity'));
        $this->assertEquals(150, $item->fresh()->unit_price);

        $cancel = app(EcommerceOrderItemCancellationService::class);
        $cancel->cancel($order, ['reason' => 'Cancel one package', 'items' => [['order_item_id' => $item->id, 'quantity' => 1]]], null);
        $this->assertSame(8, $a->fresh()->stock);
        $this->assertSame(5, $variant->fresh()->stock);
        $this->assertSame(1, $sellerOrder->fresh()->quantity_total);
        $cancel->cancel($order->fresh(), ['reason' => 'Cancel remaining package', 'items' => [['order_item_id' => $item->id, 'quantity' => 1]]], null);
        $this->assertSame(10, $a->fresh()->stock);
        $this->assertSame(6, $variant->fresh()->stock);
        $this->assertSame('cancelled', $order->fresh()->order_status);
        $this->assertEquals(0, $sellerOrder->fresh()->seller_net_total);
        $this->assertSame(0, $sellerOrder->fresh()->quantity_total);
    }

    public function test_combined_bundle_and_standalone_stock_demand_is_rejected_before_an_order_is_created(): void
    {
        $seller = $this->seller('Stock seller');
        $a = $this->product($seller, 'Limited component');
        $b = $this->product($seller, 'Other component');
        $definition = $this->definition($a, $b);
        $definition['items'][0]['quantity'] = 2;
        $bundle = app(EcommerceBundleService::class)->save($definition, sellerId: $seller->id);
        $items = collect([
            (object) ['product_id' => $bundle->id, 'variant_id' => null, 'configuration' => [], 'quantity' => 5],
            (object) ['product_id' => $a->id, 'variant_id' => null, 'quantity' => 1],
        ]);

        try {
            app(EcommerceBundleService::class)->assertCheckoutStock($items, collect([$bundle->id => $bundle, $a->id => $a]), collect());
            $this->fail('The combined demand exceeds the component stock.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items', $exception->errors());
        }
        $this->assertDatabaseCount('ecommerce_orders', 0);
        $this->assertSame(10, $a->fresh()->stock);
        $this->assertSame(10, $b->fresh()->stock);
    }

    public function test_mix_match_requires_exact_eligible_selection_and_respects_repeat_policy(): void
    {
        $seller = $this->seller('Mix seller');
        $a = $this->product($seller, 'Mix A');
        $b = $this->product($seller, 'Mix B');
        $c = $this->product($seller, 'Mix C');
        $data = [...$this->definition($a, $b), 'bundle_type' => 'mix_match', 'required_items' => 3, 'allow_repeated_items' => false];
        $data['items'][] = ['component_product_id' => $c->id, 'variant_policy' => 'fixed', 'quantity' => 1];
        $bundle = app(EcommerceBundleService::class)->save($data, sellerId: $seller->id);
        $ids = $bundle->bundle->items->pluck('id', 'component_product_id');
        $endpoint = "/api/v1/ecommerce/bundles/{$bundle->id}/quote";
        $this->postJson($endpoint, ['quantity' => 1, 'configuration' => ['bundle_items' => [$ids[$a->id] => 1]]])
            ->assertUnprocessable()->assertJsonValidationErrors('configuration');
        $this->postJson($endpoint, ['quantity' => 1, 'configuration' => ['bundle_items' => [$ids[$a->id] => 2, $ids[$b->id] => 1]]])
            ->assertUnprocessable()->assertJsonValidationErrors('configuration');
        $this->postJson($endpoint, ['quantity' => 1, 'configuration' => ['bundle_items' => [$ids[$a->id] => 1, $ids[$b->id] => 1, $ids[$c->id] => 1]]])
            ->assertOk()->assertJsonPath('data.pricing.unit_price', '150.00')->assertJsonCount(3, 'data.bundle.components');
        $this->postJson($endpoint, ['quantity' => 1, 'configuration' => ['bundle_items' => [999999 => 3]]])->assertUnprocessable();
        $this->getJson('/api/v1/ecommerce/products/'.$bundle->slug)->assertOk()->assertJsonCount(3, 'data.bundle.choices');
    }

    public function test_mix_match_checkout_reserves_and_cancels_only_selected_products(): void
    {
        $seller = $this->seller('Repeat seller');
        $a = $this->product($seller, 'Repeat A');
        $b = $this->product($seller, 'Repeat B');
        $c = $this->product($seller, 'Unselected C');
        $data = [...$this->definition($a, $b), 'bundle_type' => 'mix_match', 'required_items' => 3, 'allow_repeated_items' => true];
        $data['items'][] = ['component_product_id' => $c->id, 'variant_policy' => 'fixed', 'quantity' => 1];
        $bundle = app(EcommerceBundleService::class)->save($data, sellerId: $seller->id);
        $ids = $bundle->bundle->items->pluck('id', 'component_product_id');
        PaymentMethod::create(['key' => 'cash_on_delivery', 'name' => 'Cash', 'direction' => 'receive', 'is_active' => true, 'is_checkout_enabled' => true, 'configuration' => ['type' => 'cash']]);
        $request = Request::create('/api/v1/ecommerce/checkout', 'POST');
        $request->setUserResolver(fn () => null);
        $checkout = app(EcommerceCheckoutService::class);
        $session = $checkout->start($request, ['source' => 'buy_now', 'product_id' => $bundle->id, 'quantity' => 2, 'configuration' => ['bundle_items' => [$ids[$a->id] => 2, $ids[$b->id] => 1]]]);
        $request->headers->set('X-Checkout-Token', $session['checkout_token']);
        $placed = $checkout->place($request, ['expected_grand_total' => $session['session']['grand_total'], 'contact' => ['name' => 'Test customer', 'email' => 'mix@example.test'], 'shipping_address' => ['address' => 'Test address'], 'billing_same_as_shipping' => true, 'payment_method' => 'cash_on_delivery']);
        $order = EcommerceOrder::findOrFail($placed['order']['id']);
        $item = $order->items()->sole();
        $this->assertCount(2, $item->pricing_snapshot['bundle']['components']);
        $this->assertArrayNotHasKey('choices', $item->pricing_snapshot['bundle']);
        $this->assertSame(6, $a->fresh()->stock);
        $this->assertSame(8, $b->fresh()->stock);
        $this->assertSame(10, $c->fresh()->stock);
        app(EcommerceOrderItemCancellationService::class)->cancel($order, ['reason' => 'Cancel mixed package', 'items' => [['order_item_id' => $item->id, 'quantity' => 2]]], null);
        $this->assertSame(10, $a->fresh()->stock);
        $this->assertSame(10, $b->fresh()->stock);
        $this->assertSame(10, $c->fresh()->stock);
    }

    public function test_adding_mix_match_choices_keeps_existing_cart_selection_ids_valid(): void
    {
        $seller = $this->seller('Stable selection seller');
        $a = $this->product($seller, 'Stable A');
        $b = $this->product($seller, 'Stable B');
        $c = $this->product($seller, 'Stable C');
        $data = [...$this->definition($a, $b), 'bundle_type' => 'mix_match', 'required_items' => 3];
        $data['items'][] = ['component_product_id' => $c->id, 'variant_policy' => 'fixed', 'quantity' => 1];
        $service = app(EcommerceBundleService::class);
        $bundle = $service->save($data, sellerId: $seller->id);
        $selection = ['bundle_items' => $bundle->bundle->items->mapWithKeys(fn ($item) => [$item->id => 1])->all()];
        $d = $this->product($seller, 'Stable D');
        $data['items'][] = ['component_product_id' => $d->id, 'variant_policy' => 'fixed', 'quantity' => 1];
        $bundle = $service->save($data, $bundle);
        $quote = $service->resolve($bundle, $selection, true);
        $this->assertTrue($quote['selection_complete']);
        $this->assertCount(3, $quote['components']);
        $this->assertEqualsCanonicalizing(array_keys($selection['bundle_items']), array_column($quote['components'], 'id'));
        $data['items'] = array_slice($data['items'], 1);
        $bundle = $service->save($data, $bundle);
        $this->expectException(ValidationException::class);
        $service->resolve($bundle, $selection, true);
    }

    public function test_twenty_mix_match_choices_use_batch_queries_and_stay_out_of_catalog_payloads(): void
    {
        $seller = $this->seller('Batch seller');
        $products = collect(range(1, 20))->map(fn ($number) => $this->product($seller, "Batch product {$number}"));
        $data = [...$this->definition($products[0], $products[1]), 'bundle_type' => 'mix_match', 'required_items' => 3];
        $data['items'] = $products->map(fn ($product) => ['component_product_id' => $product->id, 'variant_policy' => 'fixed', 'quantity' => 1])->all();
        $bundle = app(EcommerceBundleService::class)->save($data, sellerId: $seller->id)->fresh();
        DB::enableQueryLog();
        DB::flushQueryLog();
        $quote = app(EcommerceBundleService::class)->resolve($bundle);
        $queries = count(DB::getQueryLog());
        DB::disableQueryLog();
        $this->assertCount(20, $quote['choices']);
        $this->assertLessThanOrEqual(4, $queries);
        app(EcommercePriceResolver::class)->attachExtensions(collect([$bundle]), Request::create('/products'));
        $this->assertArrayNotHasKey('choices', $bundle->getAttribute('storefront_extensions')['bundle']);
        $storefront = app(EcommerceStorefrontService::class);
        $cards = $storefront->productCardQuery()->whereKey($bundle->id)->get();
        $storefront->prepareProductCards($cards, Request::create('/products'));
        $this->assertTrue($cards->sole()->getAttribute('bundle_quote')['in_stock']);
        $this->assertArrayNotHasKey('choices', $cards->sole()->getAttribute('storefront_extensions')['bundle']);
    }

    private function seller(string $name): Seller
    {
        $user = User::factory()->create(['name' => $name, 'user_type' => 'vendor', 'status' => 'active']);

        return Seller::create(['user_id' => $user->id, 'display_name' => $name, 'slug' => str($name)->slug(), 'contact_email' => $user->email, 'status' => 'active'])->setRelation('user', $user);
    }

    private function product(Seller $seller, string $title): EcommerceProduct
    {
        return EcommerceProduct::create(['seller_id' => $seller->id, 'title' => $title, 'slug' => str($title)->slug(), 'sku' => str($title)->slug(), 'short_description' => 'Bundle test component', 'product_type' => 'physical', 'regular_price' => 100, 'stock' => 10, 'manage_stock' => true, 'shipping_type' => 'free', 'status' => 'published', 'visibility' => 'public']);
    }

    private function definition(EcommerceProduct $a, EcommerceProduct $b): array
    {
        return ['title' => 'Seller bundle', 'slug' => 'seller-bundle-'.$a->id, 'sku' => 'BUNDLE-'.$a->id, 'status' => 'published', 'visibility' => 'public', 'pricing_type' => 'fixed_price', 'pricing_value' => 150, 'items' => [['component_product_id' => $a->id, 'variant_policy' => 'fixed', 'quantity' => 1], ['component_product_id' => $b->id, 'variant_policy' => 'fixed', 'quantity' => 1]]];
    }
}
