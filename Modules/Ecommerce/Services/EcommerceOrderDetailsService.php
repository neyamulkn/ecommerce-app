<?php

namespace Modules\Ecommerce\Services;

use App\Http\Resources\Admin\PaymentTransactionResource;
use App\Models\OnlinePayment;
use App\Models\OnlinePaymentRefund;
use App\Services\Payment\PaymentGateways;
use App\Services\StoreCreditService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Contracts\SellerShippingPolicy;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceShipment;

class EcommerceOrderDetailsService
{
    public function __construct(
        private readonly EcommerceReturnService $returns,
        private readonly EcommercePaymentRefundAllocator $refunds,
        private readonly StoreCreditService $storeCredit,
        private readonly EcommerceSettingsService $settings,
        private readonly SellerShippingPolicy $sellers,
        private readonly EcommerceCourierService $couriers,
        private readonly EcommerceOnlinePaymentService $onlinePayments,
        private readonly PaymentGateways $gateways,
    ) {}

    public function workspace(EcommerceOrder $order): array
    {
        return [
            'summary' => $this->summary($order),
            'overview' => $this->overview($order),
        ];
    }

    public function summary(EcommerceOrder $order): array
    {
        $order->load(['activeInvoice' => fn ($query) => $query->select([
            'invoices.id', 'invoices.source_type', 'invoices.source_id',
            'invoices.invoice_no', 'invoices.payment_status',
        ])]);

        return [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'sales_channel' => $order->sales_channel,
            'order_status' => $order->order_status,
            'payment_status' => $order->activeInvoice?->payment_status ?: $order->payment_status,
            'placed_at' => $order->placed_at,
            'invoice' => $order->activeInvoice ? [
                'id' => $order->activeInvoice->id,
                'invoice_no' => $order->activeInvoice->invoice_no,
            ] : null,
            'requires_shipping' => $this->requiresShipping($order),
        ];
    }

    public function overview(EcommerceOrder $order): array
    {
        $order->load([
            'items:id,order_id,seller_id,product_id,variant_id,product_name,sku,variant_snapshot,quantity,regular_unit_price,unit_price,line_total,discount_total,pricing_source,pricing_snapshot,cancellation_policy,return_profile,is_cancellable,is_returnable,return_window_days,cancelled_quantity,cancelled_total',
            'assignedStaff:id,name,email,phone',
        ]);
        $sellers = $this->sellerNames($order->items);

        return [
            'id' => $order->id,
            'customer_name' => $order->customer_name,
            'customer_email' => $order->customer_email,
            'customer_phone' => $order->customer_phone,
            'assigned_staff' => $order->assignedStaff?->only(['id', 'name', 'email', 'phone']),
            'items_count' => $order->items->count(),
            'currency' => $order->currency,
            'regular_subtotal' => number_format(
                $order->items->sum(fn ($item): float => (float) $item->regular_unit_price
                    * max(0, (int) $item->quantity - (int) $item->cancelled_quantity)
                ),
                2,
                '.',
                '',
            ),
            'subtotal' => $order->subtotal,
            'discount_total' => $order->discount_total,
            'shipping_total' => $order->shipping_total,
            'payment_fee' => $order->payment_fee,
            'cod_advance' => data_get($order->metadata, 'cod.advance', 0),
            'parcels' => data_get($order->metadata, 'shipping.parcels', []),
            'tax_total' => $order->tax_total,
            'grand_total' => $order->grand_total,
            'billing_address' => $order->billing_address,
            'shipping_address' => $order->shipping_address,
            'customer_note' => $order->customer_note,
            'items' => $order->items->map(fn ($item): array => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'variant_id' => $item->variant_id,
                'product_name' => $item->product_name,
                'seller' => $sellers[$item->seller_id] ?? null,
                'sku' => $item->sku,
                'image' => data_get($item->pricing_snapshot, 'image'),
                'variant' => $item->variant_snapshot,
                'bundle' => data_get($item->pricing_snapshot, 'bundle'),
                'quantity' => $item->quantity,
                'cancelled_quantity' => $item->cancelled_quantity,
                'cancellation_policy' => $item->cancellation_policy,
                'return_profile' => $item->return_profile,
                'is_cancellable' => $item->is_cancellable,
                'is_returnable' => $item->is_returnable,
                'return_window_days' => $item->return_window_days,
                'regular_unit_price' => $item->regular_unit_price,
                'unit_price' => $item->unit_price,
                'line_total' => $item->line_total,
                'discount_total' => $item->discount_total,
                'pricing_source' => $item->pricing_source,
            ])->values(),
        ];
    }

    /** @return array<int, string> keyed by seller id */
    private function sellerNames(Collection $items): array
    {
        $ids = $items->pluck('seller_id')->filter()->unique()->values()->all();

        return $ids === [] ? [] : $this->sellers->sellerNames($ids);
    }

    public function fulfillment(EcommerceOrder $order): array
    {
        $order->load([
            'items' => fn ($query) => $query
                ->select([
                    'id', 'order_id', 'seller_id', 'product_id', 'product_name', 'sku', 'quantity',
                    'cancelled_quantity', 'unit_price', 'line_total',
                ])
                ->with('product:id,product_type'),
            'shipments' => fn ($query) => $query
                ->select([
                    'id', 'order_id', 'shipment_number', 'status', 'courier_name',
                    'tracking_number', 'tracking_url', 'note', 'shipped_at',
                    'delivered_at', 'created_at', 'updated_at', 'courier_provider', 'courier_state',
                    'courier_status', 'courier_error', 'courier_checked_at', 'cod_amount', 'cod_received_at',
                ])
                ->with('items:id,shipment_id,order_item_id,quantity'),
            'stockMovements' => fn ($query) => $query
                ->select([
                    'id', 'order_id', 'product_name', 'sku', 'movement_type', 'quantity_change',
                    'stock_before', 'stock_after', 'source', 'note', 'created_by', 'created_at',
                ])
                ->with('creator:id,name')
                ->limit(100),
        ]);

        $sellers = $this->sellerNames($order->items);
        $quantities = [];
        foreach ($order->shipments as $shipment) {
            foreach ($shipment->items as $shipmentItem) {
                $itemId = (int) $shipmentItem->order_item_id;
                $quantities[$itemId] ??= ['allocated' => 0, 'shipped' => 0];
                if ($shipment->status !== 'cancelled') {
                    $quantities[$itemId]['allocated'] += (int) $shipmentItem->quantity;
                }
                if (in_array($shipment->status, ['shipped', 'delivered'], true)) {
                    $quantities[$itemId]['shipped'] += (int) $shipmentItem->quantity;
                }
            }
        }

        return [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'order_status' => $order->order_status,
            'payment_status' => $order->payment_status,
            'has_refundable_gateway_payment' => $this->refunds->hasRefundableGatewayPayment($order),
            'currency' => $order->currency,
            'requires_shipping' => $order->items->contains(
                fn ($item): bool => ! $item->product || $item->product->product_type !== 'digital',
            ),
            // Each seller sends its own parcel, so a shipment should not mix sellers.
            'separate_parcels' => (bool) data_get($order->metadata, 'shipping.separate_parcels'),
            'items' => $order->items->map(function ($item) use ($quantities, $sellers): array {
                $progress = $quantities[(int) $item->id] ?? ['allocated' => 0, 'shipped' => 0];

                return [
                    'id' => $item->id,
                    'product_name' => $item->product_name,
                    'seller_id' => $item->seller_id,
                    'seller' => $sellers[$item->seller_id] ?? null,
                    'sku' => $item->sku,
                    'quantity' => $item->quantity,
                    'cancelled_quantity' => $item->cancelled_quantity,
                    'unit_price' => $item->unit_price,
                    'line_total' => $item->line_total,
                    'allocated_quantity' => $progress['allocated'],
                    'shipped_quantity' => $progress['shipped'],
                    'remaining_quantity' => max(0, (int) $item->quantity - (int) $item->cancelled_quantity - $progress['allocated']),
                ];
            })->values(),
            'couriers' => $this->couriers->options(),
            'shipments' => $order->shipments->map(fn (EcommerceShipment $shipment): array => [
                'id' => $shipment->id,
                'shipment_number' => $shipment->shipment_number,
                'status' => $shipment->status,
                'courier_name' => $shipment->courier_name,
                'tracking_number' => $shipment->tracking_number,
                'tracking_url' => $shipment->tracking_url,
                'note' => $shipment->note,
                'shipped_at' => $shipment->shipped_at,
                'delivered_at' => $shipment->delivered_at,
                'created_at' => $shipment->created_at,
                'courier_provider' => $shipment->courier_provider,
                'courier_state' => $shipment->courier_state,
                'courier_status' => $shipment->courier_status,
                'courier_error' => $shipment->courier_error,
                'courier_checked_at' => $shipment->courier_checked_at,
                'cod_amount' => $shipment->cod_amount,
                'cod_received_at' => $shipment->cod_received_at,
                'can_send' => $this->couriers->canSend($shipment),
                'cash_to_collect' => $this->couriers->canSend($shipment) ? $this->couriers->cashToCollect($order, $shipment) : null,
                'items' => $shipment->items->map(fn ($item): array => [
                    'order_item_id' => $item->order_item_id,
                    'product_name' => $order->items->firstWhere('id', $item->order_item_id)?->product_name,
                    'quantity' => $item->quantity,
                ])->values(),
            ])->values(),
            'stock_movements' => $order->stockMovements->map(fn ($movement): array => [
                'id' => $movement->id,
                'product_name' => $movement->product_name,
                'sku' => $movement->sku,
                'movement_type' => $movement->movement_type,
                'quantity_change' => $movement->quantity_change,
                'stock_before' => $movement->stock_before,
                'stock_after' => $movement->stock_after,
                'source' => $movement->source,
                'note' => $movement->note,
                'created_by' => $movement->creator?->name,
                'created_at' => $movement->created_at,
            ])->values(),
        ];
    }

    public function payments(EcommerceOrder $order): array
    {
        $order->load([
            'activeInvoice.payments' => fn ($query) => $query
                ->limit(100)
                ->with([
                    'receiver:id,name',
                    'originalPayment:id,payment_no',
                    'refunds:id,original_payment_id,type,status,amount',
                    'attachments.media',
                ]),
            'attachments' => fn ($query) => $query
                ->where('title', 'Payment proof')
                ->limit(1)
                ->with('media'),
        ]);
        $invoice = $order->activeInvoice;
        $proof = $order->attachments->firstWhere('title', 'Payment proof');
        $storeCreditEnabled = (bool) $this->settings->value('store_credit.enabled', false)
            && (bool) $order->customer_id;
        $customer = $storeCreditEnabled ? $order->customer()->first() : null;

        return [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'order_status' => $order->order_status,
            'payment_status' => $invoice?->payment_status ?: $order->payment_status,
            'payment_method' => $order->payment_method,
            'payment_method_name' => data_get($order->metadata, 'payment_method_name'),
            'payment_submission' => data_get($order->metadata, 'payment_submission'),
            'cod_advance' => data_get($order->metadata, 'cod.advance', 0),
            'online' => $this->online($order),
            'currency' => $order->currency,
            'store_credit' => [
                'enabled' => (bool) $customer,
                'balance' => number_format(
                    $customer ? $this->storeCredit->balance($customer, $order->currency) : 0,
                    2,
                    '.',
                    '',
                ),
                'default_refund_destination' => $this->settings->value(
                    'store_credit.default_refund_destination',
                    'original_payment',
                ),
            ],
            'invoice' => $invoice ? [
                'id' => $invoice->id,
                'invoice_no' => $invoice->invoice_no,
                'payment_status' => $invoice->payment_status,
                'currency' => $invoice->currency,
                'total' => $invoice->total,
                'paid_amount' => $invoice->paid_amount,
                'due_amount' => $invoice->due_amount,
                'payments' => PaymentTransactionResource::collection($invoice->payments)->resolve(),
            ] : null,
            'payment_proof' => $proof?->media ? [
                'id' => $proof->id,
                'name' => $proof->media->original_name,
                'mime_type' => $proof->media->mime_type,
            ] : null,
        ];
    }

    private function online(EcommerceOrder $order): array
    {
        $payments = OnlinePayment::query()
            ->with('refunds')
            ->where('source_type', $order->getMorphClass())
            ->where('source_id', $order->id)
            ->latest('id')
            ->limit(20)
            ->get();
        $amount = $this->onlinePayments->amountToPay($order);
        $canPay = $amount > 0 && $this->onlinePayments->methods()->isNotEmpty();

        return [
            'waiting' => data_get($order->metadata, 'online_payment') !== null
                && $order->payment_status === 'unpaid' && $order->order_status === 'pending',
            'risky' => (bool) data_get($order->metadata, 'online_payment.risky'),
            'pay_url' => $canPay ? url($this->onlinePayments->payPath($order)) : null,
            'amount_to_pay' => $canPay ? $amount : 0,
            'payments' => $payments->map(fn (OnlinePayment $payment): array => [
                ...$payment->only([
                    'id', 'number', 'status', 'amount', 'charged_amount', 'charged_currency', 'label', 'note',
                    'payment_transaction_id', 'created_at',
                ]),
                'gateway' => $this->gateways->find($payment->gateway)?->name() ?? $payment->gateway,
                // Whether money can go back from here, without the gateway's own dashboard.
                'can_refund' => filled($payment->gateway_reference) && $this->gateways->ready($payment->gateway) !== null,
                'refunds' => $payment->refunds
                    ->map(fn (OnlinePaymentRefund $refund): array => $refund->only(['id', 'amount', 'status', 'note', 'created_at']))
                    ->values(),
            ])->values(),
        ];
    }

    public function returns(EcommerceOrder $order): array
    {
        $order->load([
            'items:id,order_id,product_id,variant_id,product_name,sku,quantity,cancellation_policy,return_profile,is_cancellable,is_returnable,return_window_days,cancelled_quantity',
            'shipments' => fn ($query) => $query
                ->select(['id', 'order_id', 'status', 'delivered_at'])
                ->with('items:id,shipment_id,order_item_id,quantity'),
            'returns' => fn ($query) => $query
                ->select([
                    'id', 'order_id', 'return_number', 'status', 'reason', 'customer_note',
                    'admin_note', 'requested_refund_amount', 'refunded_amount', 'requested_at',
                    'refund_destination', 'approved_at', 'received_at', 'completed_at',
                ])
                ->with(['items' => fn ($items) => $items
                    ->select([
                        'id', 'return_id', 'order_item_id', 'quantity',
                        'refund_amount', 'condition', 'restock',
                    ])
                    ->with('orderItem:id,product_name,sku')]),
        ]);

        return [
            'id' => $order->id,
            'order_status' => $order->order_status,
            'payment_status' => $order->payment_status,
            'has_refundable_gateway_payment' => $this->refunds->hasRefundableGatewayPayment($order),
            'currency' => $order->currency,
            'items' => $order->items->map(fn ($item): array => [
                'id' => $item->id,
                'product_name' => $item->product_name,
                'sku' => $item->sku,
                'quantity' => $item->quantity,
                'cancelled_quantity' => $item->cancelled_quantity,
                'cancellation_policy' => $item->cancellation_policy,
                'return_profile' => $item->return_profile,
                'is_cancellable' => $item->is_cancellable,
                'is_returnable' => $item->is_returnable,
                'return_window_days' => $item->return_window_days,
            ])->values(),
            'returns' => $this->returns->details($order),
        ];
    }

    public function timeline(EcommerceOrder $order): array
    {
        $order->load(['activities' => fn ($query) => $query
            ->select([
                'id', 'subject_type', 'subject_id', 'group', 'type', 'title',
                'description', 'data', 'actor_name', 'created_at',
            ])
            ->limit(100)]);

        return [
            'id' => $order->id,
            'activity_history' => $order->activities->map(fn ($activity): array => [
                'id' => $activity->id,
                'group' => $activity->group,
                'type' => $activity->type,
                'title' => $activity->title,
                'description' => $activity->description,
                'source' => data_get($activity->data, 'source'),
                'changed_by' => $activity->actor_name,
                'created_at' => $activity->created_at,
            ])->values(),
        ];
    }

    private function requiresShipping(EcommerceOrder $order): bool
    {
        return DB::table('ecommerce_order_items')
            ->leftJoin('ecommerce_products', 'ecommerce_products.id', '=', 'ecommerce_order_items.product_id')
            ->where('ecommerce_order_items.order_id', $order->id)
            ->where(fn ($query) => $query
                ->whereNull('ecommerce_order_items.product_id')
                ->orWhereNull('ecommerce_products.id')
                ->orWhere('ecommerce_products.product_type', '!=', 'digital'))
            ->exists();
    }
}
