<?php

namespace Modules\Ecommerce\Services;

use Carbon\CarbonInterface;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceProduct;

class EcommerceOrderPolicyService
{
    public function __construct(private readonly EcommerceSettingsService $settings) {}

    public function snapshot(EcommerceProduct $product): array
    {
        $returnProfile = $product->return_profile ?: 'store-default';
        $returnable = $returnProfile !== 'non-returnable';

        return [
            'cancellation_policy' => $product->cancellation_policy ?: 'standard',
            'return_profile' => $returnProfile,
            'is_cancellable' => ($product->cancellation_policy ?: 'standard') !== 'final-sale',
            'is_returnable' => $returnable,
            'return_window_days' => $returnable ? $this->returnWindowDays($returnProfile) : null,
        ];
    }

    public function customerCancellation(EcommerceOrder $order): array
    {
        $enabled = (bool) $this->settings->value('cancellations.customer_requests_enabled', true);
        $order->loadMissing(['items', 'shipments.items', 'activeInvoice']);

        $itemCancellationReason = match (true) {
            ! $enabled => 'Online cancellation is unavailable. Please contact the store for help.',
            in_array($order->order_status, ['cancelled', 'completed', 'partially_returned', 'returned'], true) => 'This order can no longer be cancelled.',
            in_array($order->payment_status, ['paid', 'partial'], true)
                || in_array($order->activeInvoice?->payment_status, ['paid', 'partial'], true) => 'Please contact the store because a payment has already been received.',
            $order->shipments->contains(fn ($shipment): bool => $shipment->status !== 'cancelled' && $shipment->items->isNotEmpty()) => 'Preparation or shipping has already started. Please contact the store for help.',
            ! in_array($order->order_status, ['pending', 'confirmed'], true) => 'This order has already entered fulfillment.',
            default => null,
        };
        $reason = $itemCancellationReason
            ?? ($order->items->contains(fn (EcommerceOrderItem $item): bool => (
                (int) $item->quantity - (int) $item->cancelled_quantity
            ) > 0 && ! $item->is_cancellable)
                ? 'This order contains a final-sale item that cannot be cancelled online.'
                : null);

        return [
            'can_cancel' => $reason === null,
            'reason' => $reason,
            'can_cancel_items' => $itemCancellationReason === null
                && $order->items->contains(fn (EcommerceOrderItem $item): bool => (
                    (int) $item->quantity - (int) $item->cancelled_quantity
                ) > 0 && $item->is_cancellable),
            'item_reason' => $itemCancellationReason,
        ];
    }

    public function customerReturnEligibility(
        EcommerceOrderItem $item,
        ?CarbonInterface $deliveredAt,
    ): array {
        if (! $item->is_returnable) {
            return ['can_return' => false, 'reason' => 'Final-sale item', 'deadline' => null];
        }

        $windowDays = (int) ($item->return_window_days
            ?: $this->settings->value('returns.return_window_days', 14));
        $deadline = $deliveredAt?->copy()->addDays($windowDays);

        if ($deadline?->isPast()) {
            return [
                'can_return' => false,
                'reason' => 'Return window ended',
                'deadline' => $deadline->toIso8601String(),
            ];
        }

        return [
            'can_return' => true,
            'reason' => null,
            'deadline' => $deadline?->toIso8601String(),
        ];
    }

    private function returnWindowDays(string $profile): int
    {
        if (preg_match('/^(\d+)-days$/', $profile, $matches)) {
            return min(365, max(1, (int) $matches[1]));
        }

        return (int) $this->settings->value('returns.return_window_days', 14);
    }
}
