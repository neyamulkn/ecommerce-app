<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerReturnResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'return_number' => $this->return_number,
            'order_number' => $this->order?->order_number,
            'status' => $this->status,
            'reason' => $this->reason,
            'customer_note' => $this->when($this->relationLoaded('items'), $this->customer_note),
            'seller_note' => $this->when($this->relationLoaded('items'), $this->admin_note),
            'currency' => $this->order?->currency,
            'requested_refund_amount' => $this->requested_refund_amount,
            'refunded_amount' => $this->refunded_amount,
            'items_count' => isset($this->items_count) ? (int) $this->items_count : null,
            'quantity_total' => isset($this->quantity_total) ? (int) $this->quantity_total : null,
            'requested_at' => $this->requested_at?->toISOString(),
            'can_manage' => (bool) $request->attributes->get('seller_returns_enabled', false),
            'customer' => $this->whenLoaded('order', fn (): array => [
                'name' => $this->order->customer_name,
                'email' => $this->when($this->relationLoaded('items'), $this->order->customer_email),
                'phone' => $this->when($this->relationLoaded('items'), $this->order->customer_phone),
                'shipping_address' => $this->when($this->relationLoaded('items'), $this->order->shipping_address),
            ]),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item): array => [
                'id' => $item->id,
                'order_item_id' => $item->order_item_id,
                'product_name' => $item->orderItem?->product_name,
                'sku' => $item->orderItem?->sku,
                'image' => data_get($item->orderItem?->pricing_snapshot, 'image'),
                'quantity' => (int) $item->quantity,
                'refund_amount' => $item->refund_amount,
                'condition' => $item->condition,
                'restock' => (bool) $item->restock,
            ])->values()),
        ];
    }
}
