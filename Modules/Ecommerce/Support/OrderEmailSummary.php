<?php

namespace Modules\Ecommerce\Support;

use App\Models\PaymentMethod;
use App\Support\AddressFormatter;
use Illuminate\Support\Str;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceReturnItem;
use Modules\Ecommerce\Models\EcommerceShipment;

/**
 * What a customer order email shows under its message: the items, totals, payment, delivery address and,
 * for shipment updates, the courier and tracking link. Amounts are formatted here, so the template stays plain.
 */
final class OrderEmailSummary
{
    private const MAX_ITEMS = 10;

    /**
     * @param  bool  $withPaymentInstructions  show how to pay (order placed, still unpaid, offline method)
     */
    public static function for(
        EcommerceOrder $order,
        bool $withPaymentInstructions = false,
        ?string $shipmentNumber = null,
    ): array {
        $order->loadMissing(['items', 'activeInvoice']);

        $returned = EcommerceReturnItem::refundedQuantitiesForOrder($order->id);
        $items = $order->items
            ->map(fn (EcommerceOrderItem $item): ?array => self::item($order, $item, $returned[$item->id] ?? 0))
            ->filter()
            ->values();

        return [
            'items' => $items->take(self::MAX_ITEMS)->all(),
            'moreItems' => max(0, $items->count() - self::MAX_ITEMS),
            'totals' => self::totals($order),
            'payment' => self::payment($order, $withPaymentInstructions),
            'shippingAddress' => AddressFormatter::format((array) $order->shipping_address),
            'shipment' => $shipmentNumber ? self::shipment($order, $shipmentNumber) : null,
        ];
    }

    // Same units and prices the order subtotal is built from: cancelled and refunded-returned units are left out.
    private static function item(EcommerceOrder $order, EcommerceOrderItem $item, int $returned): ?array
    {
        $quantity = (int) $item->quantity - (int) $item->cancelled_quantity - $returned;
        if ($quantity <= 0) {
            return null;
        }

        return [
            'name' => $item->product_name,
            'variant' => OrderItemVariantLabel::from($item->variant_snapshot),
            'quantity' => $quantity,
            'total' => self::money((float) $item->unit_price * $quantity, $order),
        ];
    }

    private static function totals(EcommerceOrder $order): array
    {
        $rows = [['label' => 'Subtotal', 'value' => self::money($order->subtotal, $order)]];

        if ((float) $order->discount_total > 0) {
            $rows[] = ['label' => 'Discount', 'value' => '- '.self::money($order->discount_total, $order)];
        }

        $rows[] = [
            'label' => 'Shipping',
            'value' => (float) $order->shipping_total > 0 ? self::money($order->shipping_total, $order) : 'Free',
        ];

        if ((float) $order->payment_fee > 0) {
            $rows[] = ['label' => 'Cash on delivery charge', 'value' => self::money($order->payment_fee, $order)];
        }

        if ((float) $order->tax_total > 0) {
            $rows[] = ['label' => 'Tax', 'value' => self::money($order->tax_total, $order)];
        }

        $rows[] = ['label' => 'Total', 'value' => self::money($order->grand_total, $order), 'strong' => true];

        return $rows;
    }

    private static function payment(EcommerceOrder $order, bool $withInstructions): array
    {
        $invoice = $order->activeInvoice;
        $due = $invoice ? (float) $invoice->due_amount : (float) $order->grand_total;
        $method = $order->payment_method
            ? PaymentMethod::query()->where('key', $order->payment_method)->first(['id', 'name', 'configuration'])
            : null;
        $instructions = $withInstructions && $due > 0
            ? trim((string) data_get($method?->configuration, 'checkout_instructions'))
            : '';

        return [
            'method' => data_get($order->metadata, 'payment_method_name') ?: $method?->name,
            'status' => Str::headline((string) ($invoice?->payment_status ?: $order->payment_status)),
            'due' => $due > 0 ? self::money($due, $order) : null,
            'instructions' => $instructions !== '' ? $instructions : null,
        ];
    }

    private static function shipment(EcommerceOrder $order, string $shipmentNumber): ?array
    {
        $shipment = EcommerceShipment::query()
            ->where('order_id', $order->id)
            ->where('shipment_number', $shipmentNumber)
            ->first(['courier_name', 'tracking_number', 'tracking_url']);

        if (! $shipment || (! $shipment->courier_name && ! $shipment->tracking_number && ! $shipment->tracking_url)) {
            return null;
        }

        $url = (string) $shipment->tracking_url;

        return [
            'courier' => $shipment->courier_name,
            'trackingNumber' => $shipment->tracking_number,
            'trackingUrl' => preg_match('#^https?://#i', $url) ? $url : null,
        ];
    }

    private static function money(mixed $amount, EcommerceOrder $order): string
    {
        return format_currency((float) $amount, $order->currency);
    }
}
