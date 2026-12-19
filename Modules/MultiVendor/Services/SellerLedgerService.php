<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\MultiVendor\Models\SellerLedgerEntry;
use Modules\MultiVendor\Models\SellerOrder;
use Modules\MultiVendor\Models\SellerPayout;

class SellerLedgerService
{
    public function __construct(private readonly SellerPortalSettings $settings) {}

    public function recordDeliveredShipment(EcommerceShipment $shipment): void
    {
        if ($shipment->status !== 'delivered') {
            return;
        }

        $shipment->loadMissing([
            'order:id,order_number,currency',
            'items:id,shipment_id,order_item_id,quantity',
            'items.orderItem:id,seller_id,seller_order_id,quantity,line_total,seller_commission_amount,seller_net_amount',
        ]);
        $availableAt = ($shipment->delivered_at ?? now())->copy()->addDays($this->settings->settlementHoldDays());
        $now = now();
        $rows = [];

        foreach ($shipment->items as $shipmentItem) {
            $item = $shipmentItem->orderItem;
            if (! $item?->seller_id || ! $item->seller_order_id) {
                continue;
            }

            $ratio = (int) $shipmentItem->quantity / max(1, (int) $item->quantity);
            $gross = round((float) $item->line_total * $ratio, 2);
            $commission = round((float) $item->seller_commission_amount * $ratio, 2);
            $net = max(0, round((float) $item->seller_net_amount * $ratio, 2));
            if ($net <= 0) {
                continue;
            }

            $rows[] = [
                'seller_id' => $item->seller_id,
                'seller_order_id' => $item->seller_order_id,
                'order_item_id' => $item->id,
                'entry_type' => 'sale_earning',
                'direction' => 'credit',
                'currency' => $shipment->order->currency,
                'amount' => $net,
                'gross_amount' => $gross,
                'commission_amount' => $commission,
                'description' => 'Earning from '.$shipment->order->order_number,
                'idempotency_key' => "shipment:{$shipment->id}:item:{$shipmentItem->id}:earning",
                'metadata' => json_encode([
                    'shipment_id' => $shipment->id,
                    'shipment_quantity' => (int) $shipmentItem->quantity,
                ], JSON_THROW_ON_ERROR),
                'available_at' => $availableAt,
                'occurred_at' => $shipment->delivered_at ?? $now,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        $sellerOrderIds = $shipment->items->pluck('orderItem.seller_order_id')->filter()->unique();
        $sellerOrders = SellerOrder::query()->whereIn('id', $sellerOrderIds)->where('shipping_earning', '>', 0)->get();
        foreach ($sellerOrders as $sellerOrder) {
            $rows[] = [
                'seller_id' => $sellerOrder->seller_id,
                'seller_order_id' => $sellerOrder->id,
                'order_item_id' => null,
                'entry_type' => 'shipping_earning',
                'direction' => 'credit',
                'currency' => $shipment->order->currency,
                'amount' => $sellerOrder->shipping_earning,
                'gross_amount' => 0,
                'commission_amount' => 0,
                'description' => 'Delivery charge of '.$shipment->order->order_number,
                // Once per order, however many shipments the seller splits it into.
                'idempotency_key' => "seller-order:{$sellerOrder->id}:shipping",
                'metadata' => json_encode(['shipment_id' => $shipment->id], JSON_THROW_ON_ERROR),
                'available_at' => $availableAt,
                'occurred_at' => $shipment->delivered_at ?? $now,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            $this->persist($rows);
        }
    }

    public function reverseCompletedReturn(EcommerceReturn $return): void
    {
        if ($return->status !== 'completed' || (float) $return->refunded_amount <= 0) {
            return;
        }

        $return->loadMissing([
            'order:id,order_number,currency',
            'items:id,return_id,order_item_id,quantity,refund_amount',
            'items.orderItem:id,seller_id,seller_order_id,quantity,line_total,seller_commission_amount,seller_net_amount',
        ]);
        $itemIds = $return->items->pluck('order_item_id')->filter()->values();
        $available = SellerLedgerEntry::query()
            ->whereIn('order_item_id', $itemIds)
            ->where('entry_type', 'sale_earning')
            ->selectRaw('order_item_id, MAX(available_at) as available_at')
            ->groupBy('order_item_id')
            ->pluck('available_at', 'order_item_id');
        $refundRatio = min(1, (float) $return->refunded_amount / max(0.01, (float) $return->requested_refund_amount));
        $now = now();
        $rows = [];

        foreach ($return->items as $returnItem) {
            $item = $returnItem->orderItem;
            if (! $item?->seller_id || ! $item->seller_order_id) {
                continue;
            }

            $quantityRatio = (int) $returnItem->quantity / max(1, (int) $item->quantity);
            $gross = round((float) $item->line_total * $quantityRatio * $refundRatio, 2);
            $commission = round((float) $item->seller_commission_amount * $quantityRatio * $refundRatio, 2);
            $net = max(0, round((float) $item->seller_net_amount * $quantityRatio * $refundRatio, 2));
            if ($net <= 0) {
                continue;
            }

            $rows[] = [
                'seller_id' => $item->seller_id,
                'seller_order_id' => $item->seller_order_id,
                'order_item_id' => $item->id,
                'return_id' => $return->id,
                'entry_type' => 'return_reversal',
                'direction' => 'debit',
                'currency' => $return->order->currency,
                'amount' => $net,
                'gross_amount' => $gross,
                'commission_amount' => $commission,
                'description' => 'Return adjustment for '.$return->order->order_number,
                'idempotency_key' => "return:{$return->id}:item:{$returnItem->id}:reversal",
                'metadata' => json_encode(['refund_ratio' => $refundRatio], JSON_THROW_ON_ERROR),
                'available_at' => $available->get($item->id) ?? $now,
                'occurred_at' => $return->completed_at ?? $now,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            $this->persist($rows);
        }
    }

    public function recordPaidPayout(SellerPayout $payout): void
    {
        SellerLedgerEntry::query()->firstOrCreate(
            ['idempotency_key' => "payout:{$payout->id}:paid"],
            [
                'seller_id' => $payout->seller_id,
                'payout_id' => $payout->id,
                'entry_type' => 'payout',
                'direction' => 'debit',
                'currency' => $payout->currency,
                'amount' => $payout->amount,
                'description' => 'Payout '.$payout->payout_number,
                'available_at' => $payout->paid_at ?? now(),
                'occurred_at' => $payout->paid_at ?? now(),
            ],
        );
    }

    private function persist(array $rows): void
    {
        DB::transaction(function () use ($rows): void {
            DB::table('sellers')
                ->whereIn('id', collect($rows)->pluck('seller_id')->unique()->sort()->values())
                ->orderBy('id')
                ->lockForUpdate()
                ->get(['id']);
            // Entries that exist stay as they are. An empty update list would make this a plain insert that fails on them.
            DB::table('seller_ledger_entries')->upsert($rows, ['idempotency_key'], ['idempotency_key']);
        });
    }
}
