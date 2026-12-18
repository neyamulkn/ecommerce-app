<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Expense;
use App\Models\PaymentMethod;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Services\CurrencyService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Data\SellerCommissionBenefit;
use Modules\MultiVendor\Database\Seeders\SellerFinanceCategorySeeder;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerCommissionRule;
use Modules\MultiVendor\Models\SellerOrder;
use Modules\MultiVendor\Models\SellerPayout;
use Modules\MultiVendor\Models\SellerPayoutMethod;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Modules\MultiVendor\Services\AdminSellerFinanceService;
use Modules\MultiVendor\Services\SellerCommissionService;
use Modules\MultiVendor\Services\SellerFinanceService;
use Modules\MultiVendor\Services\SellerLedgerService;
use Modules\MultiVendor\Services\SellerOrderFulfillmentService;
use Modules\MultiVendor\Services\SellerOrderProjectionService;
use Modules\MultiVendor\Services\SellerPayoutAccountingService;
use Modules\MultiVendor\Services\SellerPortalSettings;
use Modules\MultiVendor\Services\SellerReturnProjectionService;
use Modules\MultiVendor\Services\SellerReturnService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'MultiVendor')]
class MultiVendorSellerFulfillmentTest extends TestCase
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

        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(MultiVendorServiceProvider::class);

        Route::middleware('api')
            ->prefix('api/v1')
            ->group(base_path('Modules/MultiVendor/Routes/api.php'));
    }

    public function test_mixed_cart_is_projected_into_seller_orders_with_item_snapshots(): void
    {
        [$order, $sellerA, $sellerB] = $this->mixedSellerOrder();

        app(SellerOrderProjectionService::class)->project($order);

        $this->assertDatabaseCount('seller_orders', 2);
        $this->assertSame(2, SellerOrder::query()->where('seller_id', $sellerA->id)->value('item_count'));
        $this->assertSame(1, SellerOrder::query()->where('seller_id', $sellerB->id)->value('item_count'));
        $this->assertDatabaseMissing('ecommerce_order_items', [
            'order_id' => $order->id,
            'seller_id' => null,
        ]);
    }

    public function test_seller_fulfillment_is_blocked_in_admin_mode_and_enabled_by_admin_setting(): void
    {
        [$order, $seller] = $this->mixedSellerOrder();
        app(SellerOrderProjectionService::class)->project($order);
        $sellerOrder = SellerOrder::query()->where('seller_id', $seller->id)->firstOrFail();
        $service = app(SellerOrderFulfillmentService::class);

        try {
            $service->createShipment($seller, $sellerOrder, ['status' => 'processing'], $seller->user);
            $this->fail('Admin-managed fulfillment should block seller shipment creation.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('fulfillment', $exception->errors());
        }

        app(SellerPortalSettings::class)->update([
            'registration_enabled' => true,
            'require_email_verification' => true,
            'require_admin_approval' => true,
            'fulfillment_mode' => 'seller',
        ]);

        $details = $service->createShipment($seller, $sellerOrder, [
            'status' => 'processing',
            'courier_name' => 'Test Courier',
            'tracking_number' => 'TRACK-100',
        ], $seller->user);

        $this->assertCount(1, $details->shipments);
        $this->assertSame('processing', $details->status);
        $this->assertDatabaseHas('ecommerce_shipments', [
            'seller_order_id' => $sellerOrder->id,
            'courier_name' => 'Test Courier',
            'tracking_number' => 'TRACK-100',
        ]);
    }

    public function test_seller_can_cancel_only_their_own_unfulfilled_quantity(): void
    {
        [$order, $sellerA, $sellerB] = $this->mixedSellerOrder();
        app(SellerOrderProjectionService::class)->project($order);
        $sellerOrder = SellerOrder::query()->where('seller_id', $sellerA->id)->firstOrFail();
        $ownItem = $order->items()->where('seller_order_id', $sellerOrder->id)->firstOrFail();
        $otherItem = $order->items()->where('seller_id', $sellerB->id)->firstOrFail();

        $this->actingAs($sellerA->user, 'seller');
        $endpoint = "/api/v1/seller/orders/{$sellerOrder->id}/cancel-items";

        $this->postJson($endpoint, [
            'reason' => 'Item is unavailable',
            'items' => [['order_item_id' => $otherItem->id, 'quantity' => 1]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('items');

        $this->postJson($endpoint, [
            'reason' => 'One unit is unavailable',
            'items' => [['order_item_id' => $ownItem->id, 'quantity' => 1]],
        ])->assertOk()
            ->assertJsonPath('data.items.0.cancelled_quantity', 1)
            ->assertJsonPath('data.items.0.active_quantity', 1);

        $this->assertSame(0, $otherItem->refresh()->cancelled_quantity);
        $this->assertSame(1, $ownItem->refresh()->cancelled_quantity);
        $this->assertSame(2, $sellerOrder->refresh()->quantity_total);
    }

    public function test_full_order_cancellation_zeros_every_seller_balance(): void
    {
        [$order] = $this->mixedSellerOrder();
        $projection = app(SellerOrderProjectionService::class);
        $projection->project($order);

        $order->update(['payment_status' => 'unpaid']);
        app(EcommerceOrderLifecycleService::class)->transition($order->fresh(), 'cancelled');

        SellerOrder::query()->where('order_id', $order->id)->get()->each(function (SellerOrder $sellerOrder): void {
            $this->assertSame('cancelled', $sellerOrder->status);
            $this->assertSame(0, $sellerOrder->item_count);
            $this->assertSame(0, $sellerOrder->quantity_total);
            $this->assertSame(0.0, (float) $sellerOrder->grand_total);
            $this->assertSame(0.0, (float) $sellerOrder->commission_total);
            $this->assertSame(0.0, (float) $sellerOrder->seller_net_total);
        });
    }

    public function test_customer_return_is_split_by_seller_and_only_enabled_seller_can_process_it(): void
    {
        [$order, $sellerA, $sellerB] = $this->mixedSellerOrder();
        app(SellerOrderProjectionService::class)->project($order);
        $return = EcommerceReturn::query()->create([
            'order_id' => $order->id,
            'return_number' => 'RET-MULTI-1',
            'status' => 'requested',
            'reason' => 'Test return',
            'requested_refund_amount' => 2600,
            'requested_at' => now(),
        ]);
        foreach ($order->items()->get() as $item) {
            $return->items()->create([
                'order_item_id' => $item->id,
                'quantity' => $item->quantity,
                'refund_amount' => $item->line_total,
            ]);
        }

        app(SellerReturnProjectionService::class)->project($return);

        $this->assertDatabaseCount('ecommerce_returns', 2);
        $sellerAReturn = EcommerceReturn::query()->where('seller_id', $sellerA->id)->firstOrFail();
        $sellerBReturn = EcommerceReturn::query()->where('seller_id', $sellerB->id)->firstOrFail();
        $this->assertSame('1700.00', $sellerAReturn->requested_refund_amount);
        $this->assertSame('900.00', $sellerBReturn->requested_refund_amount);
        $this->assertSame($sellerAReturn->request_group_uuid, $sellerBReturn->request_group_uuid);

        $service = app(SellerReturnService::class);
        try {
            $service->transition($sellerA, $sellerAReturn, ['status' => 'approved'], $sellerA->user);
            $this->fail('Admin-managed returns should block seller processing.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('return', $exception->errors());
        }

        app(SellerPortalSettings::class)->update([
            'registration_enabled' => true,
            'require_email_verification' => true,
            'require_admin_approval' => true,
            'fulfillment_mode' => 'admin',
            'return_management_mode' => 'seller',
        ]);

        $updated = $service->transition(
            $sellerA,
            $sellerAReturn,
            ['status' => 'approved'],
            $sellerA->user,
        );

        $this->assertSame('approved', $updated->status);
        $this->assertSame('requested', $sellerBReturn->refresh()->status);
    }

    public function test_refunded_return_updates_only_the_returning_sellers_order(): void
    {
        [$order, $sellerA, $sellerB] = $this->mixedSellerOrder();
        app(SellerOrderProjectionService::class)->project($order);
        $order->forceFill(['order_status' => 'partially_returned'])->save();
        $item = $order->items()->where('product_name', 'Product A1')->firstOrFail();
        $return = EcommerceReturn::query()->create([
            'order_id' => $order->id,
            'return_number' => 'RET-MULTI-2',
            'status' => 'completed',
            'reason' => 'Test return',
            'requested_refund_amount' => 500,
            'refunded_amount' => 500,
            'requested_at' => now(),
        ]);
        $return->items()->create(['order_item_id' => $item->id, 'quantity' => 1, 'refund_amount' => 500]);

        event('ecommerce.return.completed', [$return->fresh()]);

        $sellerAOrder = SellerOrder::query()->where('seller_id', $sellerA->id)->firstOrFail();
        $sellerBOrder = SellerOrder::query()->where('seller_id', $sellerB->id)->firstOrFail();
        $this->assertSame('partially_returned', $sellerAOrder->status);
        $this->assertEquals(1200, (float) $sellerAOrder->grand_total);
        $this->assertSame(2, $sellerAOrder->quantity_total);
        $this->assertSame('completed', $sellerBOrder->status);
        $this->assertEquals(900, (float) $sellerBOrder->grand_total);
    }
    public function test_commission_rules_follow_the_fixed_resolution_order(): void
    {
        [$order, $seller] = $this->mixedSellerOrder();
        $item = $order->items()->with('product.categories')->firstOrFail();
        $category = Category::query()->create([
            'module_key' => 'ecommerce',
            'name' => 'Commission Category',
            'slug' => 'commission-category',
            'status' => true,
        ]);
        $item->product->categories()->attach($category->id, ['is_primary' => true]);

        $global = $this->commissionRule('global_default', 10);
        $priceBand = SellerCommissionRule::query()->create([
            'scope' => 'global_price_band',
            'name' => 'All price bands',
            'is_active' => true,
        ]);
        $priceBand->priceBands()->create([
            'minimum_amount' => 0,
            'maximum_amount' => null,
            'calculation_type' => 'percentage',
            'percentage_rate' => 9,
        ]);
        $categoryRule = $this->commissionRule('category', 8, categoryId: $category->id);
        $sellerRule = $this->commissionRule('seller', 7, sellerId: $seller->id);
        $sellerCategory = $this->commissionRule('seller_category', 6, $seller->id, $category->id);

        $this->assertCommissionSnapshot($item->fresh(), 'seller_category', 60);
        $sellerCategory->delete();
        $this->assertCommissionSnapshot($item->fresh(), 'seller', 70);
        $sellerRule->delete();
        $this->assertCommissionSnapshot($item->fresh(), 'category', 80);
        $categoryRule->delete();
        $this->assertCommissionSnapshot($item->fresh(), 'global_price_band', 90);
        $priceBand->delete();
        $this->assertCommissionSnapshot($item->fresh(), 'global_default', 100);
        $global->delete();
    }

    public function test_subscription_benefit_contract_adjusts_the_base_commission_without_extra_rule_types(): void
    {
        [$order, $seller] = $this->mixedSellerOrder();
        $item = $order->items()->firstOrFail();
        SellerCommissionRule::query()->create([
            'scope' => 'seller',
            'seller_id' => $seller->id,
            'name' => 'Combined seller rate',
            'calculation_type' => 'percentage_plus_fixed',
            'percentage_rate' => 5,
            'fixed_amount' => 10,
            'is_active' => true,
        ]);
        $this->app->instance(SellerCommissionBenefitResolver::class, new class implements SellerCommissionBenefitResolver
        {
            public function forSellers(Collection $sellerIds): Collection
            {
                return $sellerIds->mapWithKeys(fn (int $sellerId): array => [
                    $sellerId => new SellerCommissionBenefit('discount', 50, 'subscription', 99),
                ]);
            }
        });

        $snapshot = app(SellerCommissionService::class)->snapshots(collect([$item]))[$item->id];

        $this->assertSame(70.0, $snapshot['base_commission']);
        $this->assertSame(35.0, $snapshot['commission']);
        $this->assertSame(35.0, $snapshot['benefit_adjustment']);
        $this->assertSame('subscription', $snapshot['benefit_source_type']);
        $this->assertSame(99, $snapshot['benefit_source_id']);
    }

    public function test_paid_seller_payout_is_recorded_once_in_seller_ledger_and_accounts_finance(): void
    {
        [$order, $seller] = $this->mixedSellerOrder();
        $order->update(['currency' => app(CurrencyService::class)->defaultCode()]);
        $this->commissionRule('global_default', 10);
        app(SellerOrderProjectionService::class)->project($order);

        app(SellerPortalSettings::class)->update([
            'settlement_hold_days' => 0,
            'minimum_payout_amount' => 1,
        ]);

        $sellerOrder = SellerOrder::query()->where('seller_id', $seller->id)->firstOrFail();
        $shipment = EcommerceShipment::query()->create([
            'order_id' => $order->id,
            'seller_order_id' => $sellerOrder->id,
            'shipment_number' => 'SHIP-PAYOUT-1',
            'status' => 'delivered',
            'delivered_at' => now(),
        ]);
        foreach ($order->items()->where('seller_order_id', $sellerOrder->id)->get() as $item) {
            $shipment->items()->create([
                'order_item_id' => $item->id,
                'quantity' => $item->quantity,
            ]);
        }
        app(SellerLedgerService::class)->recordDeliveredShipment($shipment);

        $method = SellerPayoutMethod::query()->create([
            'seller_id' => $seller->id,
            'method_type' => 'bank',
            'label' => 'Primary bank',
            'account_name' => $seller->display_name,
            'details' => ['account_number' => 'TEST-100'],
            'is_default' => true,
            'is_active' => true,
        ]);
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
        $this->seed(SellerFinanceCategorySeeder::class);

        $payout = app(SellerFinanceService::class)->requestPayout($seller, [
            'payout_method_id' => $method->id,
            'amount' => 1000,
            'note' => null,
        ], $seller->user);
        $admin = User::factory()->create();
        $finance = app(AdminSellerFinanceService::class);
        $payout = $finance->transition($payout, [
            'status' => 'approved',
            'payment_reference' => null,
            'note' => null,
        ], $admin);
        $payout = $finance->transition($payout, [
            'status' => 'paid',
            'payment_method' => 'cash',
            'payment_reference' => null,
            'payment_details' => [],
            'note' => 'Test settlement',
        ], $admin);

        $this->assertSame('paid', $payout->status);
        $this->assertNotNull($payout->finance_expense_id);
        $this->assertNotNull($payout->finance_payment_id);
        $this->assertDatabaseHas('seller_ledger_entries', [
            'seller_id' => $seller->id,
            'payout_id' => $payout->id,
            'entry_type' => 'payout',
            'direction' => 'debit',
            'amount' => 1000,
        ]);
        $this->assertDatabaseHas('expenses', [
            'id' => $payout->finance_expense_id,
            'module_key' => 'multi-vendor',
            'payment_status' => 'paid',
            'total_amount' => 1000,
        ]);
        $this->assertDatabaseHas('payment_transactions', [
            'id' => $payout->finance_payment_id,
            'expense_id' => $payout->finance_expense_id,
            'type' => 'expense_payment',
            'status' => 'completed',
            'amount' => 1000,
        ]);
        $this->assertSame(1, Expense::query()->where('module_key', 'multi-vendor')->count());
        $this->assertSame(1, PaymentTransaction::query()->where('module_key', 'multi-vendor')->count());

        app(SellerLedgerService::class)->recordPaidPayout($payout);
        app(SellerPayoutAccountingService::class)->recordPaidPayout(
            $payout,
            ['payment_method' => 'cash', 'payment_details' => []],
            $admin,
        );

        $this->assertSame(1, SellerPayout::query()->whereKey($payout->id)->count());
        $this->assertSame(1, Expense::query()->where('module_key', 'multi-vendor')->count());
        $this->assertSame(1, PaymentTransaction::query()->where('module_key', 'multi-vendor')->count());
        $this->assertSame(1, $seller->ledgerEntries()->where('entry_type', 'payout')->count());
    }

    /** @return array{EcommerceOrder, Seller, Seller} */
    public function test_seller_dashboard_shows_only_the_sellers_own_numbers(): void
    {
        [$order, $sellerA] = $this->mixedSellerOrder();
        app(SellerOrderProjectionService::class)->project($order);
        $this->product($sellerA, 'Almost gone', 'almost-gone', 100)->forceFill(['manage_stock' => true, 'stock' => 2])->save();

        $this->actingAs($sellerA->user, 'seller');
        $data = $this->getJson('/api/v1/seller/dashboard')->assertOk()->json('data');

        $this->assertSame(1, $data['orders']['total']);
        $this->assertSame(1, $data['orders']['open']);
        $this->assertEquals(1700, $data['orders']['month_sales']);
        $this->assertSame('ORD-MULTI-1', $data['orders']['recent'][0]['order_number']);
        $this->assertSame(3, $data['products']['published']);
        $this->assertSame(1, $data['products']['low_stock']);
        $this->assertSame(0, $data['returns']['open']);
    }
    private function mixedSellerOrder(): array
    {
        $sellerA = $this->seller('Seller A', 'seller-a@example.test');
        $sellerB = $this->seller('Seller B', 'seller-b@example.test');
        $productA1 = $this->product($sellerA, 'Product A1', 'product-a1', 500);
        $productA2 = $this->product($sellerA, 'Product A2', 'product-a2', 700);
        $productB = $this->product($sellerB, 'Product B', 'product-b', 900);
        $order = EcommerceOrder::query()->create([
            'order_number' => 'ORD-MULTI-1',
            'customer_name' => 'Test Customer',
            'customer_email' => 'customer@example.test',
            'currency' => 'BDT',
            'subtotal' => 2600,
            'discount_total' => 0,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 2600,
            'order_status' => 'confirmed',
            'payment_status' => 'paid',
            'payment_method' => 'cash',
            'placed_at' => now(),
        ]);

        $this->orderItem($order, $productA1, 2, 500);
        $this->orderItem($order, $productA2, 1, 700);
        $this->orderItem($order, $productB, 1, 900);

        return [$order, $sellerA, $sellerB];
    }

    private function seller(string $name, string $email): Seller
    {
        $user = User::factory()->create([
            'name' => $name,
            'email' => $email,
            'user_type' => 'vendor',
            'status' => 'active',
        ]);

        return Seller::query()->create([
            'user_id' => $user->id,
            'display_name' => $name,
            'slug' => str($name)->slug()->toString(),
            'contact_email' => $email,
            'status' => 'active',
        ])->setRelation('user', $user);
    }

    private function product(Seller $seller, string $title, string $slug, int $price): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'seller_id' => $seller->id,
            'title' => $title,
            'slug' => $slug,
            'short_description' => $title,
            'regular_price' => $price,
            'stock' => 100,
            'status' => 'published',
        ]);
    }

    private function orderItem(
        EcommerceOrder $order,
        EcommerceProduct $product,
        int $quantity,
        int $price,
    ): EcommerceOrderItem {
        return EcommerceOrderItem::query()->create([
            'order_id' => $order->id,
            'product_id' => $product->id,
            'product_name' => $product->title,
            'sku' => $product->sku,
            'quantity' => $quantity,
            'regular_unit_price' => $price,
            'unit_price' => $price,
            'line_total' => $quantity * $price,
            'discount_total' => 0,
        ]);
    }

    private function commissionRule(
        string $scope,
        float $rate,
        ?int $sellerId = null,
        ?int $categoryId = null,
    ): SellerCommissionRule {
        return SellerCommissionRule::query()->create([
            'scope' => $scope,
            'seller_id' => $sellerId,
            'category_id' => $categoryId,
            'name' => str($scope)->headline()->toString(),
            'calculation_type' => 'percentage',
            'percentage_rate' => $rate,
            'is_active' => true,
        ]);
    }

    private function assertCommissionSnapshot(EcommerceOrderItem $item, string $scope, float $amount): void
    {
        $snapshot = app(SellerCommissionService::class)->snapshots(collect([$item]))[$item->id];
        $this->assertSame($scope, $snapshot['scope']);
        $this->assertSame($amount, $snapshot['commission']);
    }
}
