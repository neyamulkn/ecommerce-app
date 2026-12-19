<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'order_id' => $this->order_id,
            'seller_order_number' => $this->seller_order_number,
            'order_number' => $this->order?->order_number,
            'status' => $this->status,
            'payment_status' => $this->order?->payment_status,
            'currency' => $this->currency,
            'items_subtotal' => $this->items_subtotal,
            'discount_total' => $this->discount_total,
            'grand_total' => $this->grand_total,
            'shipping_earning' => $this->shipping_earning,
            'item_count' => $this->item_count,
            'quantity_total' => $this->quantity_total,
            'placed_at' => $this->placed_at?->toISOString(),
            'can_manage_fulfillment' => (bool) $request->attributes->get('seller_fulfillment_enabled', false),
            'customer' => $this->whenLoaded('order', fn (): array => [
                'name' => $this->order->customer_name,
                'email' => $this->when($this->relationLoaded('items'), $this->order->customer_email),
                'phone' => $this->when($this->relationLoaded('items'), $this->order->customer_phone),
                'shipping_address' => $this->when($this->relationLoaded('items'), $this->order->shipping_address),
            ]),
            'payment_method' => $this->when(
                $this->relationLoaded('items'),
                $this->order?->payment_method,
            ),
            'shipments' => $this->whenLoaded('shipments', fn () => $this->shipments->map(fn ($shipment): array => [
                'id' => $shipment->id,
                'shipment_number' => $shipment->shipment_number,
                'status' => $shipment->status,
                'courier_name' => $shipment->courier_name,
                'tracking_number' => $shipment->tracking_number,
                'tracking_url' => $shipment->tracking_url,
                'note' => $shipment->note,
                'shipped_at' => $shipment->shipped_at?->toISOString(),
                'delivered_at' => $shipment->delivered_at?->toISOString(),
                'created_at' => $shipment->created_at?->toISOString(),
            ])->values()),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item): array => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_name' => $item->product_name,
                'sku' => $item->sku,
                'variant' => $item->variant_snapshot,
                'quantity' => (int) $item->quantity,
                'cancelled_quantity' => (int) $item->cancelled_quantity,
                'active_quantity' => max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                'is_cancellable' => (bool) $item->is_cancellable,
                'regular_unit_price' => $item->regular_unit_price,
                'unit_price' => $item->unit_price,
                'discount_total' => $item->discount_total,
                'line_total' => $item->line_total,
                'active_line_total' => round(
                    (float) $item->unit_price * max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                    2,
                ),
                'image' => data_get($item->pricing_snapshot, 'image'),
            ])->values()),
        ];
    }
}
