<?php

namespace Modules\Ecommerce\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CourierParcelResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            ...$this->resource->only([
                'id', 'order_id', 'shipment_number', 'status', 'courier_name', 'tracking_number', 'tracking_url',
                'courier_state', 'courier_status', 'courier_error', 'cod_amount', 'cod_received_at', 'courier_booked_at', 'courier_checked_at',
            ]),
            'order' => $this->whenLoaded('order', fn (): array => $this->order->only([
                'order_number', 'customer_name', 'customer_phone', 'currency',
            ])),
        ];
    }
}
