<?php

namespace Tests\Feature;

use App\Services\Invoice\InvoiceManager;
use App\Services\PaymentRefundService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceShipmentRequest;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceOrderBillingService;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;
use Modules\Ecommerce\Services\EcommerceOrderPolicyService;
use Modules\Ecommerce\Services\EcommercePaymentRefundAllocator;
use Modules\Ecommerce\Services\EcommerceShipmentService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceOrderLifecycleTest extends TestCase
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

    public function test_a_full_shipment_keeps_the_main_order_status_in_sync(): void
    {
        [$order, $item] = $this->orderWithItem(2);
        $shipments = app(EcommerceShipmentService::class);

        $order = $shipments->create($order, $this->shipmentData($item, 2, 'processing'), null);
        $this->assertSame('processing', $order->order_status);

        $shipment = $order->shipments()->firstOrFail();
        $order = $shipments->updateStatus($order, $shipment, 'ready_to_ship', null);
        $this->assertSame('ready_to_ship', $order->order_status);

        $order = $shipments->updateStatus($order, $shipment, 'shipped', null);
        $this->assertSame('shipped', $order->order_status);

        $order = $shipments->updateStatus($order, $shipment, 'delivered', null);
        $this->assertSame('completed', $order->order_status);
        $this->assertSame(4, $order->activities()->where('group', 'fulfillment')->count());
    }

    public function test_partial_shipping_is_reflected_and_cannot_be_cancelled(): void
    {
        [$order, $item] = $this->orderWithItem(3);
        $order = app(EcommerceShipmentService::class)->create(
            $order,
            $this->shipmentData($item, 1, 'shipped'),
            null,
        );

        $this->assertSame('partially_shipped', $order->order_status);

        $this->expectException(ValidationException::class);
        app(EcommerceOrderLifecycleService::class)->transition($order, 'cancelled');
    }

    public function test_physical_order_cannot_be_completed_without_delivery(): void
    {
        [$order] = $this->orderWithItem();

        $this->expectException(ValidationException::class);
        app(EcommerceOrderLifecycleService::class)->transition($order, 'completed');
    }

    public function test_processing_shipment_can_advance_to_ready_to_ship(): void
    {
        $request = new UpdateEcommerceShipmentRequest;

        $this->assertTrue(Validator::make(
            ['status' => 'ready_to_ship'],
            $request->rules(),
        )->passes());
    }

    public function test_customer_can_only_cancel_a_safe_unpaid_unfulfilled_order(): void
    {
        [$order] = $this->orderWithItem();
        $policies = app(EcommerceOrderPolicyService::class);

        $this->assertTrue($policies->customerCancellation($order)['can_cancel']);

        $order->update(['payment_status' => 'paid']);

        $eligibility = $policies->customerCancellation($order->fresh());
        $this->assertFalse($eligibility['can_cancel']);
        $this->assertStringContainsString('payment', $eligibility['reason']);
    }

    public function test_cancelled_item_quantity_cannot_be_allocated_to_a_shipment(): void
    {
        [$order, $item] = $this->orderWithItem(2);
        $item->update(['cancelled_quantity' => 1]);
        $shipments = app(EcommerceShipmentService::class);

        try {
            $shipments->create($order, $this->shipmentData($item, 2, 'processing'), null);
            $this->fail('Cancelled quantities must not be available for fulfillment.');
        } catch (ValidationException) {
            $this->assertDatabaseCount('ecommerce_shipments', 0);
        }

        $order = $shipments->create($order, $this->shipmentData($item, 1, 'processing'), null);
        $this->assertSame('processing', $order->order_status);
    }

    public function test_partial_item_cancellation_updates_order_and_invoice_totals(): void
    {
        [$order, $item] = $this->orderWithItem(3);
        app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);

        $order = app(EcommerceOrderItemCancellationService::class)->cancel($order, [
            'reason' => 'Customer requested a quantity change',
            'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
        ], null);

        $this->assertSame('confirmed', $order->order_status);
        $this->assertEquals(200, $order->subtotal);
        $this->assertEquals(200, $order->grand_total);
        $this->assertSame(1, $item->refresh()->cancelled_quantity);
        $this->assertSame('200.00', $order->activeInvoice()->firstOrFail()->total);
    }

    public function test_paid_item_cancellation_refunds_only_the_excess_payment(): void
    {
        [$order, $item] = $this->orderWithItem(3);
        $invoice = app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);
        app(InvoiceManager::class)->recordPayment($invoice, [
            'amount' => 300,
            'method' => 'cash',
        ]);

        $order = app(EcommerceOrderItemCancellationService::class)->cancel($order->fresh(), [
            'reason' => 'One item is unavailable',
            'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
        ], null);

        $invoice = $order->activeInvoice()->firstOrFail();
        $this->assertSame('200.00', $invoice->total);
        $this->assertSame('200.00', $invoice->paid_amount);
        $this->assertSame('paid', $order->payment_status);
        $this->assertDatabaseHas('payment_transactions', [
            'invoice_id' => $invoice->id,
            'type' => 'refund',
            'amount' => 100,
            'status' => 'completed',
        ]);
    }

    public function test_gateway_payment_must_be_refunded_externally_before_item_cancellation(): void
    {
        [$order, $item] = $this->orderWithItem(3);
        $invoice = app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);
        $payment = app(InvoiceManager::class)->recordPayment($invoice, [
            'amount' => 300,
            'method' => 'card',
            'gateway_transaction_id' => 'gateway-payment-123',
        ]);

        $this->assertTrue(
            app(EcommercePaymentRefundAllocator::class)->hasRefundableGatewayPayment($order->fresh())
        );

        try {
            app(EcommerceOrderItemCancellationService::class)->cancel($order->fresh(), [
                'reason' => 'One item is unavailable',
                'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
            ], null);
            $this->fail('Gateway refunds must not be marked completed automatically.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('Payments tab', $exception->errors()['refund'][0]);
        }

        $this->assertSame(0, $item->refresh()->cancelled_quantity);
        $this->assertEquals(300, $order->refresh()->grand_total);
        $this->assertDatabaseMissing('payment_transactions', [
            'original_payment_id' => $payment->id,
            'type' => 'refund',
        ]);

        $refund = app(PaymentRefundService::class)->refund($payment, [
            'amount' => 100,
            'method' => 'card',
            'method_info' => 'Refund completed in gateway dashboard',
            'refund_date' => now()->toDateString(),
            'reason' => 'One item is unavailable',
        ], null);

        $order = app(EcommerceOrderItemCancellationService::class)->cancel($order->fresh(), [
            'reason' => 'One item is unavailable',
            'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
        ], null);

        $this->assertSame('completed', $refund->status);
        $this->assertSame('gateway_manual_confirmation', data_get($refund->meta, 'settlement_mode'));
        $this->assertSame('gateway-payment-123', data_get($refund->meta, 'original_gateway_transaction_id'));
        $this->assertSame(1, $item->refresh()->cancelled_quantity);
        $this->assertSame('200.00', $order->activeInvoice()->firstOrFail()->paid_amount);
    }

    public function test_selecting_every_remaining_item_uses_full_order_cancellation(): void
    {
        [$order, $item] = $this->orderWithItem();
        $invoice = app(EcommerceOrderBillingService::class)->createInvoiceForOrder($order);
        app(InvoiceManager::class)->recordPayment($invoice, [
            'amount' => 100,
            'method' => 'cash',
        ]);

        $order = app(EcommerceOrderItemCancellationService::class)->cancel($order->fresh(), [
            'reason' => 'Customer cancelled the complete order',
            'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
        ], null);

        $this->assertSame('cancelled', $order->order_status);
        $this->assertSame('refunded', $order->payment_status);
        $this->assertNull($order->activeInvoice()->first());
        $this->assertDatabaseHas('payment_transactions', [
            'invoice_id' => $invoice->id,
            'type' => 'refund',
            'amount' => 100,
            'status' => 'completed',
        ]);
    }

    public function test_item_cancellation_cannot_touch_an_allocated_shipment_quantity(): void
    {
        [$order, $item] = $this->orderWithItem(2);
        $order = app(EcommerceShipmentService::class)->create(
            $order,
            $this->shipmentData($item, 1, 'processing'),
            null,
        );
        $cancellations = app(EcommerceOrderItemCancellationService::class);

        try {
            $cancellations->cancel($order, [
                'reason' => 'Customer requested cancellation',
                'items' => [['order_item_id' => $item->id, 'quantity' => 2]],
            ], null);
            $this->fail('Allocated quantities cannot be cancelled.');
        } catch (ValidationException) {
            $this->assertSame(0, $item->refresh()->cancelled_quantity);
        }

        $order = $cancellations->cancel($order->fresh(), [
            'reason' => 'Customer requested cancellation',
            'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
        ], null);
        $this->assertSame(1, $item->refresh()->cancelled_quantity);
        $this->assertSame('processing', $order->order_status);
    }

    public function test_customer_item_cancellation_rejects_an_order_with_received_payment(): void
    {
        [$order, $item] = $this->orderWithItem(2);
        $order->update(['payment_status' => 'paid']);

        try {
            app(EcommerceOrderItemCancellationService::class)->cancel($order->fresh(), [
                'reason' => 'Customer changed their mind',
                'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
            ], null, 'customer');
            $this->fail('Customers must not directly cancel paid order items.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('order', $exception->errors());
        }

        $this->assertSame(0, $item->refresh()->cancelled_quantity);
    }

    public function test_scoped_cancellation_cannot_touch_another_sellers_item(): void
    {
        [$order, $firstItem] = $this->orderWithItem();
        $secondItem = EcommerceOrderItem::query()->create([
            'order_id' => $order->id,
            'product_name' => 'Another seller product',
            'quantity' => 1,
            'regular_unit_price' => 100,
            'unit_price' => 100,
            'line_total' => 100,
            'discount_total' => 0,
        ]);

        try {
            app(EcommerceOrderItemCancellationService::class)->cancel($order, [
                'reason' => 'Item is unavailable',
                'items' => [['order_item_id' => $secondItem->id, 'quantity' => 1]],
            ], null, 'seller', [$firstItem->id]);
            $this->fail('A seller must not cancel another seller\'s item.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('items', $exception->errors());
        }

        $this->assertSame(0, $secondItem->refresh()->cancelled_quantity);
    }

    public function test_bundle_products_must_be_cancelled_together(): void
    {
        [$order, $firstItem] = $this->orderWithItem();
        $firstItem->update(['pricing_snapshot' => [
            'offer' => ['id' => 45, 'benefit_type' => 'bundle_price'],
        ]]);
        $secondItem = EcommerceOrderItem::query()->create([
            'order_id' => $order->id,
            'product_name' => 'Second bundle product',
            'quantity' => 1,
            'regular_unit_price' => 100,
            'unit_price' => 75,
            'line_total' => 75,
            'discount_total' => 25,
            'pricing_snapshot' => [
                'offer' => ['id' => 45, 'benefit_type' => 'bundle_price'],
            ],
        ]);

        try {
            app(EcommerceOrderItemCancellationService::class)->cancel($order, [
                'reason' => 'One bundle item is unavailable',
                'items' => [['order_item_id' => $firstItem->id, 'quantity' => 1]],
            ], null);
            $this->fail('A fixed-price bundle must remain intact.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('Bundle products', $exception->errors()['items'][0]);
        }

        $this->assertSame(0, $firstItem->refresh()->cancelled_quantity);
        $this->assertSame(0, $secondItem->refresh()->cancelled_quantity);
    }

    public function test_reward_offer_items_must_be_cancelled_together(): void
    {
        [$order, $item] = $this->orderWithItem(2);
        $order->update(['metadata' => [
            'promotion' => ['id' => 91, 'benefit_type' => 'buy_x_get_y'],
        ]]);

        try {
            app(EcommerceOrderItemCancellationService::class)->cancel($order->fresh(), [
                'reason' => 'Cancel one BOGO unit',
                'items' => [['order_item_id' => $item->id, 'quantity' => 1]],
            ], null);
            $this->fail('A BOGO reward set must remain intact.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('reward offer', $exception->errors()['items'][0]);
        }

        $this->assertSame(0, $item->refresh()->cancelled_quantity);
    }

    private function orderWithItem(int $quantity = 1): array
    {
        $order = EcommerceOrder::query()->create([
            'order_number' => 'EC-LIFECYCLE-'.str()->upper(str()->random(8)),
            'sales_channel' => EcommerceOrder::SALES_CHANNEL_STOREFRONT,
            'customer_name' => 'Lifecycle Customer',
            'currency' => 'BDT',
            'subtotal' => 100 * $quantity,
            'discount_total' => 0,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 100 * $quantity,
            'order_status' => 'confirmed',
            'payment_status' => 'unpaid',
            'payment_method' => 'cash_on_delivery',
            'placed_at' => now(),
        ]);
        $item = EcommerceOrderItem::query()->create([
            'order_id' => $order->id,
            'product_name' => 'Physical product',
            'quantity' => $quantity,
            'regular_unit_price' => 100,
            'unit_price' => 100,
            'line_total' => 100 * $quantity,
            'discount_total' => 0,
        ]);

        return [$order, $item];
    }

    private function shipmentData(
        EcommerceOrderItem $item,
        int $quantity,
        string $status,
    ): array {
        return [
            'status' => $status,
            'items' => [[
                'order_item_id' => $item->id,
                'quantity' => $quantity,
            ]],
        ];
    }
}
