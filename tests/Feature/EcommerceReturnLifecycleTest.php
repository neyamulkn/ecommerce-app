<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\Notification;
use App\Models\NotificationUser;
use App\Models\PaymentTransaction;
use App\Models\Role;
use App\Models\User;
use App\Services\Invoice\InvoiceManager;
use App\Services\StoreCreditService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceOrderBillingService;
use Modules\Ecommerce\Services\EcommerceReturnService;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceReturnLifecycleTest extends TestCase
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

    public function test_full_return_moves_through_each_stage_and_updates_the_order(): void
    {
        [$order, $item] = $this->deliveredOrder(2);
        $returns = app(EcommerceReturnService::class);

        $order = $returns->create($order, $this->returnData($item, 2), null, true);
        $return = $order->returns()->with('items')->firstOrFail();
        $this->assertSame('requested', $return->status);
        $this->assertFalse($returns->details($order, true)['customer_can_request']);

        $order = $returns->transition($order, $return, ['status' => 'approved'], null);
        $return = $order->returns()->with('items')->firstOrFail();
        $returnItem = $return->items->first();

        $order = $returns->transition($order, $return, [
            'status' => 'received',
            'items' => [[
                'return_item_id' => $returnItem->id,
                'condition' => 'damaged',
                'restock' => false,
            ]],
        ], null);
        $return = $order->returns()->firstOrFail();

        $order = $returns->complete($order, $return, ['refund' => false], null);

        $this->assertSame('returned', $order->order_status);
        $this->assertSame('completed', $return->refresh()->status);
        $this->assertSame(4, $order->activities()->where('group', 'return')->count());
    }

    public function test_rejected_return_releases_the_reserved_quantity(): void
    {
        [$order, $item] = $this->deliveredOrder(2);
        $returns = app(EcommerceReturnService::class);
        $order = $returns->create($order, $this->returnData($item, 1), null, true);
        $return = $order->returns()->firstOrFail();

        $order = $returns->transition($order, $return, [
            'status' => 'rejected',
            'admin_note' => 'Item is outside the policy.',
        ], null);

        $details = $returns->details($order, true);
        $this->assertSame(2, $details['returnable_quantities'][$item->id]);
        $this->assertTrue($details['customer_can_request']);
    }

    public function test_customer_window_is_applied_per_delivered_item_but_admin_can_override_it(): void
    {
        [$order, $oldItem] = $this->deliveredOrder();
        $newItem = $this->addItem($order, 'Recently delivered item');
        $oldShipment = $this->deliveredShipment($order, now()->subDays(20));
        $oldShipment->items()->create(['order_item_id' => $oldItem->id, 'quantity' => 1]);
        $newShipment = $this->deliveredShipment($order, now()->subDay());
        $newShipment->items()->create(['order_item_id' => $newItem->id, 'quantity' => 1]);

        $returns = app(EcommerceReturnService::class);
        $customer = $returns->details($order, true);
        $admin = $returns->details($order, false);

        $this->assertSame(0, $customer['returnable_quantities'][$oldItem->id]);
        $this->assertSame(1, $customer['returnable_quantities'][$newItem->id]);
        $this->assertSame(1, $admin['returnable_quantities'][$oldItem->id]);
        $this->assertSame(1, $admin['returnable_quantities'][$newItem->id]);
    }

    public function test_disabling_customer_requests_does_not_block_admin_returns(): void
    {
        InstalledPackage::query()->create([
            'slug' => 'ecommerce',
            'name' => 'Ecommerce',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => ['returns' => ['customer_requests_enabled' => false]],
        ]);
        [$order, $item] = $this->deliveredOrder();
        $returns = app(EcommerceReturnService::class);

        try {
            $returns->create($order, $this->returnData($item, 1), null, true);
            $this->fail('A customer return should be blocked when self-service is disabled.');
        } catch (ValidationException) {
            $this->assertDatabaseCount('ecommerce_returns', 0);
        }

        $returns->create($order, $this->returnData($item, 1), null, false);
        $this->assertDatabaseCount('ecommerce_returns', 1);
    }

    public function test_non_returnable_item_blocks_customer_but_not_admin_override(): void
    {
        [$order, $item] = $this->deliveredOrder();
        $item->update(['is_returnable' => false, 'return_profile' => 'non-returnable']);
        $returns = app(EcommerceReturnService::class);

        $customer = $returns->details($order->fresh(), true);
        $this->assertSame(0, $customer['returnable_quantities'][$item->id]);
        $this->assertFalse($customer['customer_can_request']);

        $returns->create($order, $this->returnData($item, 1), null, false);
        $this->assertDatabaseCount('ecommerce_returns', 1);
    }

    public function test_completed_paid_return_records_a_refund_and_syncs_payment_status(): void
    {
        [$order, $item] = $this->deliveredOrder();
        $invoice = app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);
        app(InvoiceManager::class)->recordPayment($invoice, [
            'amount' => 100,
            'method' => 'cash',
        ]);
        $this->assertSame('paid', $order->refresh()->payment_status);

        $returns = app(EcommerceReturnService::class);
        $order = $returns->create($order, $this->returnData($item, 1), null, false);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, ['status' => 'approved'], null);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, [
            'status' => 'received',
            'items' => [[
                'return_item_id' => $return->items->first()->id,
                'condition' => 'sellable',
                'restock' => false,
            ]],
        ], null);

        $order = $returns->complete(
            $order,
            $order->returns()->firstOrFail(),
            ['refund' => true],
            null,
        );

        $this->assertSame('refunded', $order->payment_status);
        $this->assertSame('100.00', $order->returns()->firstOrFail()->refunded_amount);
        $this->assertSame(1, PaymentTransaction::query()
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->where('source_id', $order->id)
            ->where('type', 'refund')
            ->where('status', 'completed')
            ->count());
    }

    public function test_refunded_partial_return_leaves_no_balance_on_the_invoice(): void
    {
        [$order, $item] = $this->deliveredOrder(2);
        $invoice = app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);
        app(InvoiceManager::class)->recordPayment($invoice, ['amount' => 200, 'method' => 'cash']);

        $returns = app(EcommerceReturnService::class);
        $order = $returns->create($order, $this->returnData($item, 1), null, false);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, ['status' => 'approved'], null);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, [
            'status' => 'received',
            'items' => [[
                'return_item_id' => $return->items->first()->id,
                'condition' => 'sellable',
                'restock' => false,
            ]],
        ], null);
        $order = $returns->complete($order, $order->returns()->firstOrFail(), ['refund' => true], null);

        $invoice->refresh();
        $this->assertEquals(100, (float) $invoice->total);
        $this->assertEquals(0, (float) $invoice->due_amount);
        $this->assertSame('paid', $order->refresh()->payment_status);
        $this->assertEquals(100, (float) $order->grand_total);
        $this->assertSame('partially_returned', $order->order_status);
    }
    public function test_completed_return_can_refund_a_registered_customer_to_store_credit(): void
    {
        InstalledPackage::query()->create([
            'slug' => 'ecommerce',
            'name' => 'Ecommerce',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => ['store_credit' => ['enabled' => true]],
        ]);
        EcommerceSettingsService::forgetSharedCache();
        $customer = Customer::query()->create([
            'customer_code' => 'CUS-CREDIT',
            'name' => 'Credit Customer',
            'status' => 'active',
        ]);
        [$order, $item] = $this->deliveredOrder();
        $order->update(['customer_id' => $customer->id]);
        $invoice = app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);
        app(InvoiceManager::class)->recordPayment($invoice, ['amount' => 100, 'method' => 'cash']);

        $returns = app(EcommerceReturnService::class);
        $order = $returns->create($order, [
            ...$this->returnData($item, 1),
            'refund_destination' => 'store_credit',
        ], null, true);
        $return = $order->returns()->with('items')->firstOrFail();
        $returns->transition($order, $return, ['status' => 'approved'], null);
        $return = $return->fresh()->load('items');
        $returns->transition($order, $return, [
            'status' => 'received',
            'items' => [[
                'return_item_id' => $return->items->first()->id,
                'condition' => 'damaged',
                'restock' => false,
            ]],
        ], null);
        $returns->complete($order, $return->fresh(), ['refund' => true], null);

        $this->assertSame(100.0, app(StoreCreditService::class)->balance($customer, 'BDT'));
        $this->assertDatabaseHas('customer_store_credit_transactions', [
            'type' => 'credit',
            'amount' => 100,
        ]);
        $this->assertSame('store_credit', $return->refresh()->refund_destination);
    }

    public function test_only_received_sellable_items_selected_for_restock_return_to_inventory(): void
    {
        $product = EcommerceProduct::query()->create([
            'title' => 'Restockable product',
            'slug' => 'restockable-product',
            'short_description' => 'Return inventory test product.',
            'regular_price' => 100,
            'stock' => 4,
            'status' => 'published',
        ]);
        [$order, $item] = $this->deliveredOrder();
        $item->update(['product_id' => $product->id]);
        $returns = app(EcommerceReturnService::class);

        $order = $returns->create($order, $this->returnData($item, 1), null, false);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, ['status' => 'approved'], null);
        $return = $order->returns()->with('items')->firstOrFail();
        $returns->transition($order, $return, [
            'status' => 'received',
            'items' => [[
                'return_item_id' => $return->items->first()->id,
                'condition' => 'sellable',
                'restock' => true,
            ]],
        ], null);

        $this->assertSame(5, $product->refresh()->stock);
        $this->assertDatabaseHas('ecommerce_stock_movements', [
            'order_id' => $order->id,
            'order_item_id' => $item->id,
            'return_id' => $return->id,
            'movement_type' => 'return_received',
            'quantity_change' => 1,
        ]);
    }

    public function test_customer_and_store_team_receive_the_correct_return_notifications(): void
    {
        $portalUser = User::factory()->create([
            'user_type' => 'customer',
            'status' => 'active',
        ]);
        $customer = Customer::query()->create([
            'customer_code' => 'CUS-RETURN-1',
            'customer_type' => 'individual',
            'name' => 'Return Customer',
            'email' => $portalUser->email,
            'status' => 'active',
            'portal_user_id' => $portalUser->id,
            'portal_enabled' => true,
        ]);
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $admin = User::factory()->create(['status' => 'active']);
        $role->users()->attach($admin->id);

        [$order, $item] = $this->deliveredOrder();
        $order->update([
            'customer_id' => $customer->id,
            'customer_name' => $customer->name,
            'customer_email' => $customer->email,
        ]);
        $returns = app(EcommerceReturnService::class);
        $order = $returns->create($order, $this->returnData($item, 1), $portalUser->id, true);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, ['status' => 'approved'], $admin->id);
        $return = $order->returns()->with('items')->firstOrFail();
        $order = $returns->transition($order, $return, [
            'status' => 'received',
            'items' => [[
                'return_item_id' => $return->items->first()->id,
                'condition' => 'damaged',
                'restock' => false,
            ]],
        ], $admin->id);
        $returns->complete($order, $order->returns()->firstOrFail(), ['refund' => false], $admin->id);

        $this->assertSame(4, NotificationUser::query()->where('user_id', $portalUser->id)->count());
        $this->assertSame(1, NotificationUser::query()->where('user_id', $admin->id)->count());
        $this->assertSame(4, Notification::query()
            ->where('type', 'ecommerce_return_status_changed')
            ->count());
        $this->assertSame(1, Notification::query()
            ->where('type', 'ecommerce_return_requested')
            ->count());
    }

    private function deliveredOrder(int $quantity = 1): array
    {
        $order = EcommerceOrder::query()->create([
            'order_number' => 'EC-RETURN-'.str()->upper(str()->random(8)),
            'sales_channel' => EcommerceOrder::SALES_CHANNEL_STOREFRONT,
            'customer_name' => 'Return Customer',
            'currency' => 'BDT',
            'subtotal' => 100 * $quantity,
            'discount_total' => 0,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 100 * $quantity,
            'order_status' => 'completed',
            'payment_status' => 'unpaid',
            'payment_method' => 'cash_on_delivery',
            'placed_at' => now()->subDays(2),
        ]);

        return [$order, $this->addItem($order, 'Returnable product', $quantity)];
    }

    private function addItem(EcommerceOrder $order, string $name, int $quantity = 1): EcommerceOrderItem
    {
        return EcommerceOrderItem::query()->create([
            'order_id' => $order->id,
            'product_name' => $name,
            'quantity' => $quantity,
            'regular_unit_price' => 100,
            'unit_price' => 100,
            'line_total' => 100 * $quantity,
            'discount_total' => 0,
        ]);
    }

    private function deliveredShipment(EcommerceOrder $order, mixed $deliveredAt): EcommerceShipment
    {
        return EcommerceShipment::query()->create([
            'order_id' => $order->id,
            'shipment_number' => 'SHP-RETURN-'.str()->upper(str()->random(8)),
            'status' => 'delivered',
            'shipped_at' => $deliveredAt,
            'delivered_at' => $deliveredAt,
        ]);
    }

    private function returnData(EcommerceOrderItem $item, int $quantity): array
    {
        return [
            'reason' => 'Damaged or defective',
            'items' => [[
                'order_item_id' => $item->id,
                'quantity' => $quantity,
            ]],
        ];
    }
}
