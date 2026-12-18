<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;

class EcommerceOrderItemCancellationService
{
    public function __construct(
        private readonly EcommerceInventoryService $inventory,
        private readonly EcommerceOrderBillingService $billing,
        private readonly EcommercePaymentRefundAllocator $refunds,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    public function cancel(
        EcommerceOrder $order,
        array $data,
        ?int $userId,
        string $source = 'admin',
        ?array $allowedItemIds = null,
    ): EcommerceOrder {
        [$order, $adjustment] = DB::transaction(function () use ($order, $data, $userId, $source, $allowedItemIds): array {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $this->ensureOrderCanBeAdjusted($order, $source);

            $requested = collect($data['items'])->keyBy('order_item_id');
            if ($allowedItemIds !== null && $requested->keys()->diff($allowedItemIds)->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'items' => 'One or more selected items are outside your order access.',
                ]);
            }
            $items = EcommerceOrderItem::query()
                ->where('order_id', $order->id)
                ->whereIn('id', $requested->keys())
                ->lockForUpdate()
                ->get()
                ->keyBy('id');
            if ($items->count() !== $requested->count()) {
                throw ValidationException::withMessages([
                    'items' => 'One or more selected items do not belong to this order.',
                ]);
            }

            if ($source === 'customer' && $items->contains(fn (EcommerceOrderItem $item): bool => ! $item->is_cancellable)) {
                throw ValidationException::withMessages([
                    'items' => 'Final-sale items cannot be cancelled online.',
                ]);
            }

            $this->ensurePromotionIntegrity($order, $requested);

            $allocated = $this->allocatedQuantities($items->keys()->all());
            $cancelledLines = collect();
            foreach ($requested as $itemId => $line) {
                $item = $items->get($itemId);
                $quantity = (int) $line['quantity'];
                $available = max(
                    0,
                    (int) $item->quantity
                        - (int) $item->cancelled_quantity
                        - (int) ($allocated[$itemId] ?? 0),
                );
                if ($quantity > $available) {
                    throw ValidationException::withMessages([
                        'items' => "Only {$available} unfulfilled unit(s) can be cancelled for {$item->product_name}.",
                    ]);
                }

                $cancelledLines->push([
                    'item' => $item,
                    'quantity' => $quantity,
                    'cancelled_total' => round(
                        ((float) $item->line_total / max(1, (int) $item->quantity)) * $quantity,
                        2,
                    ),
                ]);
            }

            $activeQuantity = (int) $order->items()
                ->selectRaw('COALESCE(SUM(quantity - cancelled_quantity), 0) as active_quantity')
                ->value('active_quantity');
            $isFullCancellation = $cancelledLines->sum('quantity') >= $activeQuantity;

            if ($isFullCancellation) {
                $order->load('activeInvoice');
                $paidAmount = (float) ($order->activeInvoice?->paid_amount ?? 0);
                $this->refunds->refund(
                    $order,
                    $paidAmount,
                    'Order cancelled: '.trim($data['reason']),
                    $userId,
                    ['order_cancellation' => true],
                );
                $order = $this->lifecycle->transition(
                    $order->fresh(),
                    'cancelled',
                    $userId,
                    $source,
                    trim($data['reason']),
                );

                return [$order, null];
            }

            foreach ($cancelledLines as $line) {
                $line['item']->update([
                    'cancelled_quantity' => (int) $line['item']->cancelled_quantity + $line['quantity'],
                    'cancelled_total' => round(
                        (float) $line['item']->cancelled_total + $line['cancelled_total'],
                        2,
                    ),
                ]);
            }

            $this->inventory->restock(
                $order,
                $cancelledLines->map(fn (array $line): array => [
                    'item' => $line['item'],
                    'quantity' => $line['quantity'],
                ]),
                'order_item_cancelled',
                $source,
                $userId,
                note: 'Unfulfilled item cancellation: '.trim($data['reason']),
            );

            $invoice = $this->billing->syncAfterItemCancellation($order);
            $refundAmount = $invoice
                ? max(0, round((float) $invoice->paid_amount - (float) $invoice->total, 2))
                : 0;
            $this->refunds->refund(
                $order,
                $refundAmount,
                'Order item cancellation: '.trim($data['reason']),
                $userId,
                ['order_item_cancellation' => true],
            );
            Event::dispatch('ecommerce.order.items_cancelled', [$order, $cancelledLines]);

            $activityItems = $cancelledLines->map(fn (array $line): array => [
                'order_item_id' => $line['item']->id,
                'product_name' => $line['item']->product_name,
                'quantity' => $line['quantity'],
                'amount' => $line['cancelled_total'],
            ])->values()->all();
            $order = $order->fresh();
            $this->activities->itemsCancelled(
                $order,
                $activityItems,
                $data['reason'],
                $refundAmount,
                $userId,
            );

            return [$order, [
                'quantity' => (int) $cancelledLines->sum('quantity'),
                'refund_amount' => $refundAmount,
            ]];
        });

        if ($adjustment) {
            $this->notifier->itemsCancelled(
                $order,
                $adjustment['quantity'],
                $adjustment['refund_amount'],
            );
        }

        return $order->refresh();
    }

    private function ensureOrderCanBeAdjusted(EcommerceOrder $order, string $source): void
    {
        if (in_array($order->order_status, ['completed', 'partially_returned', 'returned', 'cancelled'], true)) {
            throw ValidationException::withMessages([
                'order' => 'Delivered, returned, or cancelled orders must use the return workflow.',
            ]);
        }

        if ($source === 'customer' && ! in_array($order->order_status, ['pending', 'confirmed'], true)) {
            throw ValidationException::withMessages([
                'order' => 'This order has already entered fulfillment.',
            ]);
        }

        if ($source === 'customer' && in_array($order->payment_status, ['paid', 'partial'], true)) {
            throw ValidationException::withMessages([
                'order' => 'Please contact the store because a payment has already been received.',
            ]);
        }
    }

    private function ensurePromotionIntegrity(EcommerceOrder $order, $requested): void
    {
        $activeItems = EcommerceOrderItem::query()
            ->where('order_id', $order->id)
            ->whereColumn('quantity', '>', 'cancelled_quantity')
            ->get(['id', 'quantity', 'cancelled_quantity', 'pricing_snapshot']);
        $selectedQuantity = fn (EcommerceOrderItem $item): int => (int) data_get(
            $requested->get($item->id),
            'quantity',
            0,
        );

        $rewardType = data_get($order->metadata, 'promotion.benefit_type');
        if (in_array($rewardType, ['buy_x_get_y', 'cross_sell', 'free_gift'], true)
            && $activeItems->contains(fn (EcommerceOrderItem $item): bool => $selectedQuantity($item) > 0)
            && $activeItems->contains(fn (EcommerceOrderItem $item): bool => $selectedQuantity($item)
                !== max(0, (int) $item->quantity - (int) $item->cancelled_quantity))) {
            throw ValidationException::withMessages([
                'items' => 'Products in this reward offer must be cancelled together. Select all remaining items.',
            ]);
        }

        $bundleGroups = $activeItems
            ->filter(fn (EcommerceOrderItem $item): bool => data_get($item->pricing_snapshot, 'offer.benefit_type') === 'bundle_price')
            ->groupBy(fn (EcommerceOrderItem $item): int => (int) data_get($item->pricing_snapshot, 'offer.id'));

        foreach ($bundleGroups as $bundleItems) {
            if (! $bundleItems->contains(fn (EcommerceOrderItem $item): bool => $selectedQuantity($item) > 0)) {
                continue;
            }

            if ($bundleItems->contains(fn (EcommerceOrderItem $item): bool => $selectedQuantity($item)
                !== max(0, (int) $item->quantity - (int) $item->cancelled_quantity))) {
                throw ValidationException::withMessages([
                    'items' => 'Bundle products must be cancelled together. Select every remaining item in the bundle.',
                ]);
            }
        }
    }

    private function allocatedQuantities(array $itemIds): array
    {
        return DB::table('ecommerce_shipment_items')
            ->join('ecommerce_shipments', 'ecommerce_shipments.id', '=', 'ecommerce_shipment_items.shipment_id')
            ->whereIn('ecommerce_shipment_items.order_item_id', $itemIds)
            ->where('ecommerce_shipments.status', '!=', 'cancelled')
            ->groupBy('ecommerce_shipment_items.order_item_id')
            ->selectRaw('ecommerce_shipment_items.order_item_id, SUM(ecommerce_shipment_items.quantity) as quantity')
            ->pluck('quantity', 'order_item_id')
            ->map(fn ($quantity): int => (int) $quantity)
            ->all();
    }
}
