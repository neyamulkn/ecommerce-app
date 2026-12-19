<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Models\EcommerceShipmentItem;

class EcommerceShipmentService
{
    private const STATUS_PROGRESS = ['processing', 'ready_to_ship', 'shipped', 'delivered'];

    public function __construct(
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    public function create(EcommerceOrder $order, array $data, ?int $userId): EcommerceOrder
    {
        [$order, $shipment, $fromStatus] = DB::transaction(function () use ($order, $data, $userId): array {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $this->ensureOrderCanBeFulfilled($order);

            $requested = collect($data['items'])->keyBy('order_item_id');
            $orderItems = EcommerceOrderItem::query()
                ->where('order_id', $order->id)
                ->whereIn('id', $requested->keys())
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            if ($orderItems->count() !== $requested->count()) {
                throw ValidationException::withMessages(['items' => 'One or more selected items do not belong to this order.']);
            }

            $allocated = $this->allocatedQuantities($orderItems->keys()->all());
            foreach ($requested as $itemId => $line) {
                $available = $orderItems[$itemId]->quantity
                    - $orderItems[$itemId]->cancelled_quantity
                    - ($allocated[$itemId] ?? 0);
                if ((int) $line['quantity'] > $available) {
                    throw ValidationException::withMessages([
                        'items' => "Only {$available} unit(s) remain available for {$orderItems[$itemId]->product_name}.",
                    ]);
                }
            }

            $shipment = EcommerceShipment::query()->create([
                'order_id' => $order->id,
                'shipment_number' => $this->shipmentNumber($order),
                'status' => $data['status'],
                'courier_name' => $data['courier_name'] ?? null,
                'tracking_number' => $data['tracking_number'] ?? null,
                'tracking_url' => $data['tracking_url'] ?? null,
                'note' => $data['note'] ?? null,
                'created_by' => $userId,
                'shipped_at' => $data['status'] === 'shipped' ? now() : null,
            ]);

            foreach ($requested as $itemId => $line) {
                $shipment->items()->create([
                    'order_item_id' => $itemId,
                    'quantity' => (int) $line['quantity'],
                ]);
            }

            $fromStatus = $order->order_status;
            $this->refreshOrderStatus($order);
            $this->activities->shipmentChanged(
                $order,
                $shipment->shipment_number,
                null,
                $shipment->status,
                $fromStatus,
                $order->order_status,
                $userId,
            );

            return [$order, $shipment, $fromStatus];
        });

        $this->notifier->fulfillmentChanged($order, $shipment->shipment_number, $shipment->status);
        Event::dispatch('ecommerce.shipment.changed', [$shipment]);

        return $order->refresh();
    }

    public function updateStatus(
        EcommerceOrder $order,
        EcommerceShipment $shipment,
        string $toStatus,
        ?int $userId,
    ): EcommerceOrder {
        [$order, $shipment, $changed] = DB::transaction(function () use ($order, $shipment, $toStatus, $userId): array {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $shipment = EcommerceShipment::query()->lockForUpdate()->findOrFail($shipment->id);

            if ((int) $shipment->order_id !== (int) $order->id) {
                abort(404);
            }

            $fromShipmentStatus = $shipment->status;
            if ($fromShipmentStatus === $toStatus) {
                return [$order, $shipment, false];
            }

            $this->validateShipmentTransition($shipment, $toStatus);
            $shipment->update([
                'status' => $toStatus,
                'shipped_at' => $toStatus === 'shipped' ? now() : $shipment->shipped_at,
                'delivered_at' => $toStatus === 'delivered' ? now() : $shipment->delivered_at,
            ]);

            $fromStatus = $order->order_status;
            $this->refreshOrderStatus($order);
            $this->activities->shipmentChanged(
                $order,
                $shipment->shipment_number,
                $fromShipmentStatus,
                $toStatus,
                $fromStatus,
                $order->order_status,
                $userId,
            );

            // The updated copy: listeners (seller earnings) look at its new status.
            return [$order, $shipment, true];
        });

        if ($changed && $toStatus !== 'cancelled') {
            $this->notifier->fulfillmentChanged($order, $shipment->shipment_number, $toStatus);
        }
        if ($changed) {
            Event::dispatch('ecommerce.shipment.changed', [$shipment]);
        }

        return $order->refresh();
    }

    private function ensureOrderCanBeFulfilled(EcommerceOrder $order): void
    {
        if ($order->order_status === 'pending') {
            throw ValidationException::withMessages(['order' => 'Confirm the order before preparing a shipment.']);
        }
        if (in_array($order->order_status, ['completed', 'partially_returned', 'returned', 'cancelled'], true)) {
            throw ValidationException::withMessages(['order' => 'A completed or cancelled order cannot be shipped.']);
        }
    }

    private function validateShipmentTransition(EcommerceShipment $shipment, string $toStatus): void
    {
        $fromStatus = $shipment->status;
        // The customer refused the parcel and it is back in the shop: its items can be sent again or cancelled.
        if ($toStatus === 'cancelled' && $fromStatus === 'shipped' && $shipment->courier_state === CourierUpdate::RETURNED) {
            return;
        }
        if ($toStatus === 'cancelled' && in_array($fromStatus, ['processing', 'ready_to_ship'], true)) {
            return;
        }

        $fromIndex = array_search($fromStatus, self::STATUS_PROGRESS, true);
        $toIndex = array_search($toStatus, self::STATUS_PROGRESS, true);
        if ($fromIndex === false || $toIndex !== $fromIndex + 1) {
            throw ValidationException::withMessages(['status' => 'Select the next valid shipment status.']);
        }
    }

    private function refreshOrderStatus(EcommerceOrder $order): void
    {
        $totalQuantity = (int) $order->items()
            ->selectRaw('COALESCE(SUM(quantity - cancelled_quantity), 0) as fulfillable_quantity')
            ->value('fulfillable_quantity');
        $quantities = EcommerceShipmentItem::query()
            ->join('ecommerce_shipments', 'ecommerce_shipments.id', '=', 'ecommerce_shipment_items.shipment_id')
            ->where('ecommerce_shipments.order_id', $order->id)
            ->where('ecommerce_shipments.status', '!=', 'cancelled')
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'processing' THEN ecommerce_shipment_items.quantity ELSE 0 END) as processing_quantity")
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'ready_to_ship' THEN ecommerce_shipment_items.quantity ELSE 0 END) as ready_quantity")
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'shipped' THEN ecommerce_shipment_items.quantity ELSE 0 END) as shipped_quantity")
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'delivered' THEN ecommerce_shipment_items.quantity ELSE 0 END) as delivered_quantity")
            ->first();

        $processing = (int) ($quantities?->processing_quantity ?? 0);
        $ready = (int) ($quantities?->ready_quantity ?? 0);
        $shipped = (int) ($quantities?->shipped_quantity ?? 0);
        $delivered = (int) ($quantities?->delivered_quantity ?? 0);
        $inTransit = $shipped + $delivered;
        $allocated = $processing + $ready + $inTransit;

        $status = match (true) {
            $totalQuantity > 0 && $delivered >= $totalQuantity => 'completed',
            $totalQuantity > 0 && $inTransit >= $totalQuantity => 'shipped',
            $inTransit > 0 => 'partially_shipped',
            $totalQuantity > 0 && $ready >= $totalQuantity => 'ready_to_ship',
            $allocated > 0 => 'processing',
            default => 'confirmed',
        };

        $order->update(['order_status' => $status]);
        $order->refresh();
    }

    private function allocatedQuantities(array $itemIds): array
    {
        return EcommerceShipmentItem::query()
            ->join('ecommerce_shipments', 'ecommerce_shipments.id', '=', 'ecommerce_shipment_items.shipment_id')
            ->whereIn('order_item_id', $itemIds)
            ->where('ecommerce_shipments.status', '!=', 'cancelled')
            ->selectRaw('order_item_id, SUM(ecommerce_shipment_items.quantity) as allocated_quantity')
            ->groupBy('order_item_id')
            ->pluck('allocated_quantity', 'order_item_id')
            ->map(fn ($quantity): int => (int) $quantity)
            ->all();
    }

    private function shipmentNumber(EcommerceOrder $order): string
    {
        do {
            $number = 'SHP-'.$order->id.'-'.Str::upper(Str::random(6));
        } while (EcommerceShipment::query()->where('shipment_number', $number)->exists());

        return $number;
    }
}
