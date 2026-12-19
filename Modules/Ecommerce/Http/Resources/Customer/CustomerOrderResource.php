<?php

namespace Modules\Ecommerce\Http\Resources\Customer;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CustomerOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'order_number' => $this->order_number,
            'items_count' => $this->items_count,
            'currency' => $this->currency,
            'regular_subtotal' => $this->whenLoaded('items', fn () => number_format(
                $this->items->sum(fn ($item): float => (float) $item->regular_unit_price
                    * max(0, (int) $item->quantity - (int) $item->cancelled_quantity)
                ),
                2,
                '.',
                '',
            )),
            'subtotal' => $this->subtotal,
            'discount_total' => $this->discount_total,
            'shipping_total' => $this->shipping_total,
            'payment_fee' => $this->payment_fee,
            'tax_total' => $this->tax_total,
            'grand_total' => $this->grand_total,
            'order_status' => $this->order_status,
            'payment_status' => $this->payment_status,
            'payment_method' => $this->payment_method,
            'payment_method_name' => data_get($this->metadata, 'payment_method_name'),
            'payment_submission' => data_get($this->metadata, 'payment_submission'),
            'invoice' => $this->whenLoaded('activeInvoice', function () use ($request): ?array {
                if (! $this->activeInvoice) {
                    return null;
                }

                return [
                    'id' => $this->activeInvoice->id,
                    'invoice_no' => $this->activeInvoice->invoice_no,
                    'currency' => $this->activeInvoice->currency,
                    'total' => $this->activeInvoice->total,
                    'paid_amount' => $this->activeInvoice->paid_amount,
                    'due_amount' => $this->activeInvoice->due_amount,
                    'payment_status' => $this->activeInvoice->payment_status,
                    'payments' => CustomerPaymentTransactionResource::collection(
                        $this->activeInvoice->payments,
                    )->resolve($request),
                ];
            }),
            'shipping_address' => $this->shipping_address,
            'placed_at' => $this->placed_at,
            'status_history' => $this->whenLoaded('activities', fn () => $this->activities
                ->where('group', 'order_status')->map(fn ($activity): array => [
                    'id' => $activity->id,
                    'from_status' => data_get($activity->old_values, 'order_status'),
                    'to_status' => data_get($activity->new_values, 'order_status'),
                    'source' => data_get($activity->data, 'source'),
                    'note' => $activity->description,
                    'changed_by' => $activity->actor_name,
                    'created_at' => $activity->created_at,
                ])->values()),
            'activity_history' => $this->whenLoaded('activities', fn () => $this->activities->map(fn ($activity): array => [
                'id' => $activity->id,
                'group' => $activity->group,
                'type' => $activity->type,
                'title' => $activity->title,
                'description' => $activity->description,
                'source' => data_get($activity->data, 'source'),
                'created_at' => $activity->created_at,
            ])->values()),
            'shipments' => $this->whenLoaded('shipments', fn () => $this->shipments
                ->where('status', '!=', 'cancelled')
                ->map(fn ($shipment): array => [
                    'id' => $shipment->id,
                    'shipment_number' => $shipment->shipment_number,
                    'status' => $shipment->status,
                    'courier_name' => $shipment->courier_name,
                    'tracking_number' => $shipment->tracking_number,
                    'tracking_url' => $shipment->tracking_url,
                    'shipped_at' => $shipment->shipped_at,
                    'delivered_at' => $shipment->delivered_at,
                    'items' => $shipment->items->map(fn ($item): array => [
                        'order_item_id' => $item->order_item_id,
                        'quantity' => $item->quantity,
                    ])->values(),
                ])->values()),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item): array => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'variant_id' => $item->variant_id,
                'product_name' => $item->product_name,
                'sku' => $item->sku,
                'image' => data_get($item->pricing_snapshot, 'image'),
                'variant' => $item->variant_snapshot,
                'bundle' => data_get($item->pricing_snapshot, 'bundle'),
                'quantity' => $item->quantity,
                'cancelled_quantity' => $item->cancelled_quantity,
                'active_quantity' => max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                'unit_price' => $item->unit_price,
                'line_total' => $item->line_total,
                'active_line_total' => round(
                    (float) $item->unit_price
                        * max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                    2,
                ),
                'cancellation_policy' => $item->cancellation_policy,
                'return_profile' => $item->return_profile,
                'is_cancellable' => $item->is_cancellable,
                'is_returnable' => $item->is_returnable,
                'return_window_days' => $item->return_window_days,
            ])->values()),
        ];
    }
}
