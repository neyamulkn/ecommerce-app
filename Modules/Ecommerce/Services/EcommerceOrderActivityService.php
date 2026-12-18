<?php

namespace Modules\Ecommerce\Services;

use App\Models\ActivityTimeline;
use App\Services\ActivityTimelineService;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceOrderActivityService
{
    public function __construct(private readonly ActivityTimelineService $activities) {}

    public function statusChanged(
        EcommerceOrder $order,
        ?string $fromStatus,
        string $toStatus,
        ?int $userId,
        string $source,
        ?string $note = null,
    ): void {
        $label = EcommerceOrder::statusLabel($toStatus);
        $this->record(
            $order,
            eventKey: 'ecommerce.order_status_changed',
            title: 'Order '.$label,
            description: filled($note) ? trim((string) $note) : "Order status changed to {$label}.",
            group: 'order_status',
            type: 'status_changed',
            userId: $userId,
            source: $source,
            oldValues: ['order_status' => $fromStatus],
            newValues: ['order_status' => $toStatus],
        );
    }

    public function payment(
        EcommerceOrder $order,
        string $event,
        string $title,
        string $description,
        ?int $userId = null,
        string $source = 'system',
    ): void {
        $this->record($order, 'ecommerce.'.$event, $title, $description, 'payment', $event, $userId, $source);
    }

    public function shipmentChanged(
        EcommerceOrder $order,
        string $shipmentNumber,
        ?string $fromShipmentStatus,
        string $toShipmentStatus,
        string $fromOrderStatus,
        string $toOrderStatus,
        ?int $userId,
    ): void {
        $label = str($toShipmentStatus)->replace('_', ' ')->title();
        $this->record(
            $order,
            'ecommerce.shipment_status_changed',
            "Shipment {$label}",
            "Shipment {$shipmentNumber} is now {$label}.",
            'fulfillment',
            'shipment_status_changed',
            $userId,
            'admin',
            [
                'shipment_status' => $fromShipmentStatus,
                'order_status' => $fromOrderStatus,
            ],
            [
                'shipment_status' => $toShipmentStatus,
                'order_status' => $toOrderStatus,
            ],
        );
    }

    public function staffAssigned(
        EcommerceOrder $order,
        ?int $oldStaffId,
        ?int $newStaffId,
        ?int $userId,
        string $staffName,
    ): void {
        $this->record(
            $order,
            'ecommerce.order_staff_assigned',
            'Order staff updated',
            $newStaffId ? "Order assigned to {$staffName}." : 'Order staff assignment removed.',
            'assignment',
            'staff_assigned',
            $userId,
            'admin',
            ['assigned_to' => $oldStaffId],
            ['assigned_to' => $newStaffId],
            ActivityTimeline::VISIBILITY_INTERNAL,
        );
    }

    public function returnChanged(
        EcommerceOrder $order,
        string $returnNumber,
        ?string $fromStatus,
        string $toStatus,
        ?int $userId,
        string $source,
        ?string $note = null,
    ): void {
        $label = str($toStatus)->replace('_', ' ')->title();
        $this->record(
            $order,
            'ecommerce.return_status_changed',
            "Return {$label}",
            filled($note) ? trim($note) : "Return {$returnNumber} is now {$label}.",
            'return',
            'return_status_changed',
            $userId,
            $source,
            ['return_status' => $fromStatus],
            ['return_status' => $toStatus, 'return_number' => $returnNumber],
        );
    }

    public function itemsCancelled(
        EcommerceOrder $order,
        array $items,
        string $reason,
        float $refundAmount,
        ?int $userId,
    ): void {
        $quantity = collect($items)->sum('quantity');
        $description = "{$quantity} item(s) cancelled. Reason: ".trim($reason);
        if ($refundAmount > 0) {
            $description .= ' Refund recorded: '.$order->currency.' '.number_format($refundAmount, 2).'.';
        }

        $this->record(
            $order,
            'ecommerce.order_items_cancelled',
            'Order items adjusted',
            $description,
            'order_adjustment',
            'items_cancelled',
            $userId,
            'admin',
            null,
            ['cancelled_items' => $items, 'refund_amount' => $refundAmount],
        );
    }

    private function record(
        EcommerceOrder $order,
        string $eventKey,
        string $title,
        string $description,
        string $group,
        string $type,
        ?int $userId,
        string $source,
        ?array $oldValues = null,
        ?array $newValues = null,
        string $visibility = ActivityTimeline::VISIBILITY_CUSTOMER,
    ): void {
        $customerAction = in_array($source, ['storefront', 'customer'], true);
        $this->activities->record(
            eventKey: $eventKey,
            subject: $order,
            moduleKey: 'ecommerce',
            title: $title,
            description: $description,
            userId: $userId,
            group: $group,
            type: $type,
            key: $order->order_number,
            data: ['source' => $source],
            oldValues: $oldValues,
            newValues: $newValues,
            icon: match ($group) {
                'payment' => 'CreditCard',
                'return' => 'RotateCcw',
                default => 'ShoppingBag',
            },
            color: str_contains($eventKey, 'rejected') ? 'red' : 'blue',
            visibility: $visibility,
            actorType: $customerAction ? ActivityTimeline::ACTOR_CUSTOMER : null,
            actorName: $customerAction ? $order->customer_name : null,
        );
    }
}
