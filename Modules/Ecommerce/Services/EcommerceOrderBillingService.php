<?php

namespace Modules\Ecommerce\Services;

use App\Models\Invoice;
use App\Services\Invoice\InvoiceManager;
use App\Support\AddressFormatter;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Event;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceReturnItem;

class EcommerceOrderBillingService
{
    public function __construct(
        private readonly InvoiceManager $invoices,
        private readonly EcommerceOrderApprovalService $orderApproval,
        private readonly EcommerceOrderLifecycleService $lifecycle,
    ) {}

    public function createInvoiceForOrder(EcommerceOrder $order, ?int $createdBy = null): Invoice
    {
        $order->loadMissing('items');

        return $this->invoices->createForSource(
            source: $order,
            attributes: [
                'module_key' => 'ecommerce',
                'customer_id' => $order->customer_id,
                'billing_name' => $order->customer_name,
                'billing_email' => $order->customer_email,
                'billing_phone' => $order->customer_phone,
                'billing_address' => AddressFormatter::format($order->billing_address ?? []),
                'reference_no' => $order->order_number,
                'currency' => $order->currency,
                'subtotal' => $order->subtotal,
                'discount_type' => 'fixed',
                'discount_value' => $order->discount_total,
                'discount' => $order->discount_total,
                'tax_type' => 'fixed',
                'tax_value' => $order->tax_total,
                'tax' => $order->tax_total,
                'service_fee' => $order->shipping_total,
                'total' => $order->grand_total,
                'paid_amount' => 0,
                'status' => 'sent',
                'issue_date' => now()->toDateString(),
                'due_date' => null,
                'note' => $order->customer_note,
                'meta' => [
                    'coupon' => data_get($order->metadata, 'coupon'),
                    'order_number' => $order->order_number,
                    'sales_channel' => $order->sales_channel,
                    'source' => 'ecommerce_order',
                ],
            ],
            items: $order->items->values()->map(
                fn (EcommerceOrderItem $item, int $index): array => [
                    'source_item_type' => $item->getMorphClass(),
                    'source_item_id' => $item->id,
                    'module_key' => 'ecommerce',
                    'item_type' => 'product',
                    'title' => $item->product_name,
                    'description' => $this->itemDescription($item),
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                    'discount' => $item->discount_total,
                    'tax' => 0,
                    'service_fee' => 0,
                    'total' => $item->line_total,
                    'sort_order' => $index,
                    'meta' => [
                        'product_id' => $item->product_id,
                        'variant_id' => $item->variant_id,
                        'sku' => $item->sku,
                        'variant' => $item->variant_snapshot,
                        'pricing_source' => $item->pricing_source,
                        'pricing_rule_id' => $item->pricing_rule_id,
                    ],
                ],
            )->all(),
            createdBy: $createdBy,
        );
    }

    public function cancelInvoiceForOrder(EcommerceOrder $order): void
    {
        $invoice = $order->invoices()
            ->whereNotIn('status', ['cancelled', 'void'])
            ->first();

        if (! $invoice) {
            return;
        }

        $invoice->status === 'draft'
            ? $this->invoices->deleteDraft($invoice)
            : $this->invoices->cancel($invoice);
    }

    /**
     * A refunded return takes the returned units off the bill, the same way a cancellation does, so the invoice
     * shows the refunded money as settled instead of as a balance the customer still owes.
     */
    public function syncAfterRefundedReturn(EcommerceOrder $order): ?Invoice
    {
        return $this->syncAfterItemCancellation($order);
    }

    public function syncAfterItemCancellation(EcommerceOrder $order): ?Invoice
    {
        $order->loadMissing('items');
        $refundedReturns = EcommerceReturnItem::query()
            ->join('ecommerce_returns', 'ecommerce_returns.id', '=', 'ecommerce_return_items.return_id')
            ->where('ecommerce_returns.order_id', $order->id)
            ->where('ecommerce_returns.status', 'completed')
            ->where('ecommerce_returns.refunded_amount', '>', 0)
            ->groupBy('ecommerce_return_items.order_item_id')
            ->selectRaw('ecommerce_return_items.order_item_id, SUM(ecommerce_return_items.quantity) as returned')
            ->pluck('returned', 'order_item_id');
        $activeItems = $order->items->map(function (EcommerceOrderItem $item) use ($refundedReturns): array {
            $quantity = max(0, (int) $item->quantity - (int) $item->cancelled_quantity - (int) ($refundedReturns[$item->id] ?? 0));

            return [
                'item' => $item,
                'quantity' => $quantity,
                'line_total' => round((float) $item->unit_price * $quantity, 2),
                'discount' => round((float) $item->discount_total * $quantity / max(1, (int) $item->quantity), 2),
            ];
        });

        $subtotal = round($activeItems->sum('line_total'), 2);
        $manualDiscount = min(
            $subtotal,
            max(0, (float) data_get($order->metadata, 'manual_discount.amount', 0)),
        );
        $discount = round($manualDiscount + $activeItems->sum('discount'), 2);
        $total = round(max(
            0,
            $subtotal - $discount + (float) $order->shipping_total + (float) $order->tax_total,
        ), 2);

        $order->update([
            'subtotal' => $subtotal,
            'discount_total' => $discount,
            'grand_total' => $total,
        ]);

        $invoice = $order->activeInvoice()->with('items')->lockForUpdate()->first();
        if (! $invoice) {
            return null;
        }

        $invoiceItems = $invoice->items
            ->where('source_item_type', EcommerceOrderItem::MORPH_CLASS)
            ->keyBy(fn ($item): int => (int) $item->source_item_id);
        foreach ($activeItems as $line) {
            $invoiceItem = $invoiceItems->get($line['item']->id);
            if (! $invoiceItem) {
                continue;
            }

            if ($line['quantity'] === 0) {
                $invoiceItem->delete();

                continue;
            }

            $invoiceItem->update([
                'quantity' => $line['quantity'],
                'discount' => $line['discount'],
                'total' => round($line['line_total'] - $line['discount'], 2),
            ]);
        }

        $invoice->update([
            'subtotal' => $subtotal,
            'discount_type' => 'fixed',
            'discount_value' => $discount,
            'discount' => $discount,
            'tax_type' => 'fixed',
            'tax_value' => $order->tax_total,
            'tax' => $order->tax_total,
            'service_fee' => $order->shipping_total,
            'total' => $total,
        ]);

        return $this->invoices->syncPaymentTotals($invoice);
    }

    public function syncOrderPaymentStatus(Invoice $invoice): void
    {
        if ($invoice->source_type !== EcommerceOrder::MORPH_CLASS || ! $invoice->source_id) {
            return;
        }

        if (in_array($invoice->status, ['cancelled', 'void'], true)) {
            return;
        }

        $paymentStatus = $invoice->payment_status;
        if ($paymentStatus === 'unpaid' && $invoice->payments()
            ->where('type', 'refund')
            ->where('status', 'completed')
            ->exists()) {
            $paymentStatus = 'refunded';
        }

        $order = EcommerceOrder::query()->find($invoice->source_id);
        if (! $order) {
            return;
        }

        $updates = [];
        if ($order->payment_status !== $paymentStatus) {
            $updates['payment_status'] = $paymentStatus;
        }
        if ($updates !== []) {
            $order->update($updates);
            Event::dispatch('ecommerce.order.payment_status_changed', [$order->refresh()]);
        }
        if ($paymentStatus === 'paid' && $this->orderApproval->shouldConfirmPaidOrder($order->refresh())) {
            $this->lifecycle->transition($order, 'confirmed', source: 'payment');
        }
    }

    private function itemDescription(EcommerceOrderItem $item): ?string
    {
        $parts = [];

        if ($item->sku) {
            $parts[] = "SKU: {$item->sku}";
        }

        if ($item->variant_snapshot) {
            $parts[] = collect($item->variant_snapshot)
                ->map(fn ($option, $key): ?string => $this->variantOptionDescription($option, $key))
                ->filter()
                ->implode(', ');
        }

        $description = collect($parts)->filter();

        return $description->isEmpty() ? null : $description->implode(' | ');
    }

    private function variantOptionDescription(mixed $option, mixed $key): ?string
    {
        if (! is_array($option)) {
            if (! is_scalar($option)) {
                return null;
            }

            return is_string($key)
                ? Str::headline($key).': '.(string) $option
                : (string) $option;
        }

        $label = $option['attributeName']
            ?? $option['attribute_name']
            ?? $option['attribute']
            ?? $option['attributeId']
            ?? (is_string($key) ? $key : null);
        $rawValue = $option['value'] ?? $option['name'] ?? $option['label'] ?? null;
        $value = is_array($rawValue)
            ? ($rawValue['name'] ?? $rawValue['label'] ?? $rawValue['value'] ?? $rawValue['id'] ?? null)
            : $rawValue;

        if (! is_scalar($value) || trim((string) $value) === '') {
            return null;
        }

        return $label
            ? Str::headline((string) $label).': '.trim((string) $value)
            : trim((string) $value);
    }
}
