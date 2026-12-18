<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\Ecommerce\Models\EcommerceReturnItem;

class EcommerceReturnService
{
    public function __construct(
        private readonly EcommerceSettingsService $settings,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
        private readonly EcommercePaymentRefundAllocator $refunds,
        private readonly EcommerceOrderBillingService $billing,
        private readonly EcommerceInventoryService $inventory,
        private readonly EcommerceOrderPolicyService $policies,
    ) {}

    public function create(
        EcommerceOrder $order,
        array $data,
        ?int $userId,
        bool $customerRequest,
    ): EcommerceOrder {
        [$order, $return] = DB::transaction(function () use ($order, $data, $userId, $customerRequest): array {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $this->ensureCanCreate($order, $customerRequest);

            $requested = collect($data['items'])->keyBy('order_item_id');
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

            $returnable = $this->returnableQuantities(
                $order,
                $items->keys()->all(),
                $customerRequest,
            );
            foreach ($requested as $itemId => $line) {
                $available = $returnable[$itemId] ?? 0;
                if ((int) $line['quantity'] > $available) {
                    throw ValidationException::withMessages([
                        'items' => "Only {$available} unit(s) can be returned for {$items[$itemId]->product_name}.",
                    ]);
                }
            }

            $amount = $requested->map(function (array $line, int|string $itemId) use ($items): float {
                $item = $items[$itemId];
                $unitAmount = (float) $item->line_total / max(1, (int) $item->quantity);

                return round($unitAmount * (int) $line['quantity'], 2);
            })->sum();

            $return = EcommerceReturn::query()->create([
                'order_id' => $order->id,
                'return_number' => $this->returnNumber($order),
                'status' => 'requested',
                'reason' => trim($data['reason']),
                'customer_note' => filled($data['note'] ?? null) ? trim($data['note']) : null,
                'requested_refund_amount' => round($amount, 2),
                'refund_destination' => $data['refund_destination'] ?? 'original_payment',
                'requested_by' => $userId,
                'requested_at' => now(),
            ]);

            foreach ($requested as $itemId => $line) {
                $item = $items[$itemId];
                $unitAmount = (float) $item->line_total / max(1, (int) $item->quantity);
                $return->items()->create([
                    'order_item_id' => $itemId,
                    'quantity' => (int) $line['quantity'],
                    'refund_amount' => round($unitAmount * (int) $line['quantity'], 2),
                ]);
            }

            $this->activities->returnChanged(
                $order,
                $return->return_number,
                null,
                'requested',
                $userId,
                $customerRequest ? 'customer' : 'admin',
            );

            return [$order, $return];
        });

        Event::dispatch('ecommerce.return.created', [$return]);

        $this->notifier->returnChanged(
            $order,
            $return->return_number,
            'requested',
            $customerRequest ? 'request_confirmation' : 'admin_created',
        );
        if ($customerRequest) {
            $this->notifier->returnRequestedByCustomer($order, $return->return_number);
        }

        return $order->refresh();
    }

    public function transition(
        EcommerceOrder $order,
        EcommerceReturn $return,
        array $data,
        ?int $userId,
        string $source = 'admin',
    ): EcommerceOrder {
        [$order, $return] = DB::transaction(function () use ($order, $return, $data, $userId, $source): array {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $return = EcommerceReturn::query()->with('items')->lockForUpdate()->findOrFail($return->id);
            $this->ensureBelongsToOrder($return, $order);
            $fromStatus = $return->status;
            $toStatus = $data['status'];

            $allowed = [
                'requested' => ['approved', 'rejected'],
                'approved' => ['received'],
            ];
            if (! in_array($toStatus, $allowed[$fromStatus] ?? [], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Select the next valid return status.',
                ]);
            }

            $updates = ['status' => $toStatus];
            if (array_key_exists('admin_note', $data)) {
                $updates['admin_note'] = filled($data['admin_note']) ? trim($data['admin_note']) : null;
            }
            if ($toStatus === 'approved') {
                $updates += ['approved_by' => $userId, 'approved_at' => now()];
            }
            if ($toStatus === 'received') {
                $this->receiveItems($order, $return, $data['items'], $userId);
                $updates += ['received_by' => $userId, 'received_at' => now()];
            }
            if ($toStatus === 'rejected') {
                $updates += ['completed_by' => $userId, 'completed_at' => now()];
            }
            $return->update($updates);

            $this->activities->returnChanged(
                $order,
                $return->return_number,
                $fromStatus,
                $toStatus,
                $userId,
                $source,
                $return->admin_note,
            );

            return [$order, $return];
        });

        $this->notifier->returnChanged($order, $return->return_number, $return->status);

        return $order->refresh();
    }

    public function complete(
        EcommerceOrder $order,
        EcommerceReturn $return,
        array $data,
        ?int $userId,
    ): EcommerceOrder {
        [$order, $return] = DB::transaction(function () use ($order, $return, $data, $userId): array {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $return = EcommerceReturn::query()->with('items')->lockForUpdate()->findOrFail($return->id);
            $this->ensureBelongsToOrder($return, $order);

            if ($return->status !== 'received') {
                throw ValidationException::withMessages([
                    'return' => 'Receive and inspect the returned items before completing the return.',
                ]);
            }

            $refunded = 0.0;
            if ($data['refund']) {
                $refunded = $this->refundAmount($order, $return, $userId);
            }

            $return->update([
                'status' => 'completed',
                'refunded_amount' => round($refunded, 2),
                'admin_note' => filled($data['admin_note'] ?? null)
                    ? trim($data['admin_note'])
                    : $return->admin_note,
                'completed_by' => $userId,
                'completed_at' => now(),
            ]);

            if ($refunded > 0) {
                $this->billing->syncAfterRefundedReturn($order);
            }
            $this->refreshOrderStatus($order);
            $this->activities->returnChanged(
                $order,
                $return->return_number,
                'received',
                'completed',
                $userId,
                'admin',
                $refunded > 0 ? 'Return completed and refund recorded.' : 'Return completed without a payment refund.',
            );

            return [$order, $return];
        });

        $this->notifier->returnChanged($order, $return->return_number, 'completed');
        Event::dispatch('ecommerce.return.completed', [$return]);

        return $order->refresh();
    }

    public function details(EcommerceOrder $order, bool $customer = false): array
    {
        $order->loadMissing(['items', 'shipments.items', 'returns.items.orderItem']);
        $returnable = $this->returnableQuantities(
            $order,
            $order->items->pluck('id')->all(),
            $customer,
        );
        $deliveredAt = $this->deliveredAt($order);
        $windowDays = (int) $this->settings->value('returns.return_window_days', 14);
        $enabled = (bool) $this->settings->value('returns.customer_requests_enabled', true);
        $storeCreditEnabled = (bool) $order->customer_id
            && (bool) $this->settings->value('store_credit.enabled', false);
        $customerCanChooseStoreCredit = $storeCreditEnabled
            && (bool) $this->settings->value('store_credit.allow_customer_refund_choice', true);
        $itemPolicies = $customer
            ? $order->items->mapWithKeys(fn (EcommerceOrderItem $item): array => [
                $item->id => $this->policies->customerReturnEligibility(
                    $item,
                    $order->shipments
                        ->where('status', 'delivered')
                        ->filter(fn ($shipment): bool => $shipment->items->contains(
                            'order_item_id',
                            $item->id,
                        ))
                        ->max('delivered_at') ?: $deliveredAt,
                ),
            ])->all()
            : [];

        $hasReturnableItems = collect($returnable)->sum() > 0;

        return [
            'customer_can_request' => $hasReturnableItems && (! $customer || $enabled),
            'return_window_days' => $windowDays,
            'return_deadline' => $deliveredAt?->copy()->addDays($windowDays)->toIso8601String(),
            'instructions' => $this->settings->value('returns.instructions'),
            'store_credit_refund_available' => $customer ? $customerCanChooseStoreCredit : $storeCreditEnabled,
            'default_refund_destination' => $this->settings->value(
                'store_credit.default_refund_destination',
                'original_payment',
            ),
            'returnable_quantities' => $returnable,
            'item_policies' => $itemPolicies,
            'items' => $order->returns->map(fn (EcommerceReturn $return): array => [
                'id' => $return->id,
                'return_number' => $return->return_number,
                'status' => $return->status,
                'reason' => $return->reason,
                'customer_note' => $return->customer_note,
                'admin_note' => $return->admin_note,
                'requested_refund_amount' => $return->requested_refund_amount,
                'refunded_amount' => $return->refunded_amount,
                'refund_destination' => $return->refund_destination,
                'requested_at' => $return->requested_at,
                'approved_at' => $return->approved_at,
                'received_at' => $return->received_at,
                'completed_at' => $return->completed_at,
                'items' => $return->items->map(fn (EcommerceReturnItem $item): array => [
                    'id' => $item->id,
                    'order_item_id' => $item->order_item_id,
                    'product_name' => $item->orderItem?->product_name,
                    'sku' => $item->orderItem?->sku,
                    'quantity' => $item->quantity,
                    'refund_amount' => $item->refund_amount,
                    'condition' => $item->condition,
                    'restock' => $item->restock,
                ])->values(),
            ])->values(),
        ];
    }

    private function ensureCanCreate(EcommerceOrder $order, bool $customerRequest): void
    {
        if ($customerRequest && ! $this->settings->value('returns.customer_requests_enabled', true)) {
            throw ValidationException::withMessages(['return' => 'Customer return requests are currently disabled.']);
        }

        $deliveredAt = $this->deliveredAt($order);
        if (! $deliveredAt && $order->order_status !== 'completed') {
            throw ValidationException::withMessages(['return' => 'Only delivered items can be returned.']);
        }

    }

    private function returnableQuantities(
        EcommerceOrder $order,
        array $itemIds,
        bool $enforceCustomerWindow = false,
    ): array {
        if ($itemIds === []) {
            return [];
        }

        $hasDeliveredShipments = $order->relationLoaded('shipments')
            ? $order->shipments->contains('status', 'delivered')
            : $order->shipments()->where('status', 'delivered')->exists();
        if (! $hasDeliveredShipments
            && ! in_array($order->order_status, ['completed', 'partially_returned', 'returned'], true)) {
            return collect($itemIds)->mapWithKeys(fn (int $itemId): array => [$itemId => 0])->all();
        }

        $deliveredQuery = DB::table('ecommerce_shipment_items')
            ->join('ecommerce_shipments', 'ecommerce_shipments.id', '=', 'ecommerce_shipment_items.shipment_id')
            ->where('ecommerce_shipments.order_id', $order->id)
            ->where('ecommerce_shipments.status', 'delivered')
            ->whereIn('ecommerce_shipment_items.order_item_id', $itemIds);

        if ($enforceCustomerWindow) {
            $policyItems = ($order->relationLoaded('items')
                ? $order->items->whereIn('id', $itemIds)
                : $order->items()->whereIn('id', $itemIds)->get())
                ->keyBy('id');
            $delivered = collect();

            foreach ($deliveredQuery->get([
                'ecommerce_shipment_items.order_item_id',
                'ecommerce_shipment_items.quantity',
                'ecommerce_shipments.delivered_at',
            ]) as $shipmentItem) {
                $item = $policyItems->get($shipmentItem->order_item_id);
                $deliveredAt = $shipmentItem->delivered_at
                    ? Carbon::parse($shipmentItem->delivered_at)
                    : null;
                if (! $item || ! $this->policies->customerReturnEligibility($item, $deliveredAt)['can_return']) {
                    continue;
                }

                $delivered[$item->id] = (int) ($delivered[$item->id] ?? 0)
                    + (int) $shipmentItem->quantity;
            }
        } else {
            $delivered = $deliveredQuery
                ->groupBy('ecommerce_shipment_items.order_item_id')
                ->selectRaw('ecommerce_shipment_items.order_item_id, SUM(ecommerce_shipment_items.quantity) as quantity')
                ->pluck('quantity', 'order_item_id');
        }

        if (! $hasDeliveredShipments
            && $delivered->isEmpty()
            && in_array($order->order_status, ['completed', 'partially_returned', 'returned'], true)) {
            $delivered = $order->relationLoaded('items')
                ? $order->items->whereIn('id', $itemIds)->mapWithKeys(fn ($item): array => [
                    $item->id => max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                ])
                : $order->items()->whereIn('id', $itemIds)
                    ->get(['id', 'quantity', 'cancelled_quantity'])
                    ->mapWithKeys(fn ($item): array => [
                        $item->id => max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                    ]);

            if ($enforceCustomerWindow) {
                $fallbackDeliveredAt = $this->deliveredAt($order);
                $items = $order->relationLoaded('items')
                    ? $order->items->whereIn('id', $itemIds)
                    : $order->items()->whereIn('id', $itemIds)->get();
                foreach ($items as $item) {
                    if (! $this->policies->customerReturnEligibility($item, $fallbackDeliveredAt)['can_return']) {
                        $delivered[$item->id] = 0;
                    }
                }
            }
        }

        $reserved = EcommerceReturnItem::query()
            ->join('ecommerce_returns', 'ecommerce_returns.id', '=', 'ecommerce_return_items.return_id')
            ->where('ecommerce_returns.order_id', $order->id)
            ->whereNotIn('ecommerce_returns.status', ['rejected'])
            ->whereIn('ecommerce_return_items.order_item_id', $itemIds)
            ->groupBy('ecommerce_return_items.order_item_id')
            ->selectRaw('ecommerce_return_items.order_item_id, SUM(ecommerce_return_items.quantity) as quantity')
            ->pluck('quantity', 'order_item_id');

        return collect($itemIds)->mapWithKeys(fn (int $itemId): array => [
            $itemId => max(0, (int) ($delivered[$itemId] ?? 0) - (int) ($reserved[$itemId] ?? 0)),
        ])->all();
    }

    private function receiveItems(
        EcommerceOrder $order,
        EcommerceReturn $return,
        array $data,
        ?int $userId,
    ): void {
        $return->loadMissing('items.orderItem');
        $received = collect($data)->keyBy('return_item_id');
        if ($received->count() !== $return->items->count()) {
            throw ValidationException::withMessages(['items' => 'Inspect every returned item.']);
        }

        $restockLines = collect();

        foreach ($return->items as $returnItem) {
            $line = $received->get($returnItem->id);
            if (! $line) {
                throw ValidationException::withMessages(['items' => 'Inspect every returned item.']);
            }

            $restock = $line['condition'] === 'sellable' && (bool) $line['restock'];
            if ($restock && ! $returnItem->restocked_at) {
                $orderItem = $returnItem->orderItem;
                if ($orderItem) {
                    $restockLines->push([
                        'item' => $orderItem,
                        'quantity' => (int) $returnItem->quantity,
                    ]);
                }
            }

            $returnItem->update([
                'condition' => $line['condition'],
                'restock' => $restock,
                'restocked_at' => $restock ? now() : null,
            ]);
        }

        $this->inventory->restock(
            $order,
            $restockLines,
            'return_received',
            'admin',
            $userId,
            $return->id,
            "Sellable items received for return {$return->return_number}.",
        );
    }

    private function refundAmount(EcommerceOrder $order, EcommerceReturn $return, ?int $userId): float
    {
        return $this->refunds->refund(
            $order,
            (float) $return->requested_refund_amount,
            "Return {$return->return_number}: {$return->reason}",
            $userId,
            ['ecommerce_return_id' => $return->id],
            $return->refund_destination,
        );
    }

    private function refreshOrderStatus(EcommerceOrder $order): void
    {
        $returned = (int) EcommerceReturnItem::query()
            ->join('ecommerce_returns', 'ecommerce_returns.id', '=', 'ecommerce_return_items.return_id')
            ->where('ecommerce_returns.order_id', $order->id)
            ->where('ecommerce_returns.status', 'completed')
            ->sum('ecommerce_return_items.quantity');
        $ordered = (int) $order->items()
            ->selectRaw('COALESCE(SUM(quantity - cancelled_quantity), 0) as active_quantity')
            ->value('active_quantity');

        if ($returned > 0) {
            $order->update(['order_status' => $returned >= $ordered ? 'returned' : 'partially_returned']);
        }
    }

    private function deliveredAt(EcommerceOrder $order): mixed
    {
        $shipment = $order->relationLoaded('shipments')
            ? $order->shipments
                ->where('status', 'delivered')
                ->sortByDesc(fn ($item): int => $item->delivered_at?->getTimestamp() ?? 0)
                ->first()
            : $order->shipments()->where('status', 'delivered')->latest('delivered_at')->first();

        return $shipment?->delivered_at
            ?: (in_array($order->order_status, ['completed', 'partially_returned', 'returned'], true) ? $order->updated_at : null);
    }

    private function ensureBelongsToOrder(EcommerceReturn $return, EcommerceOrder $order): void
    {
        abort_unless((int) $return->order_id === (int) $order->id, 404);
    }

    private function returnNumber(EcommerceOrder $order): string
    {
        do {
            $number = 'RET-'.$order->id.'-'.Str::upper(Str::random(6));
        } while (EcommerceReturn::query()->where('return_number', $number)->exists());

        return $number;
    }
}
