<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\MultiVendor\Models\SellerOrder;

class SellerOrderProjectionService
{
    public function __construct(private readonly SellerCommissionService $commissions) {}

    public function project(EcommerceOrder $order): void
    {
        DB::transaction(function () use ($order): void {
            $items = EcommerceOrderItem::query()
                ->where('order_id', $order->id)
                ->where(function ($query): void {
                    $query->whereNotNull('seller_id')
                        ->orWhereHas('product', fn ($product) => $product->whereNotNull('seller_id'));
                })
                ->with('product.categories:id')
                ->lockForUpdate()
                ->get();

            if ($items->isEmpty()) {
                return;
            }

            $existing = $items
                ->filter(fn (EcommerceOrderItem $item): bool => $item->seller_id && filled($item->seller_commission_calculation_type))
                ->mapWithKeys(fn (EcommerceOrderItem $item): array => [$item->id => [
                    'seller_id' => (int) $item->seller_id,
                    'rule_id' => $item->seller_commission_rule_id ? (int) $item->seller_commission_rule_id : null,
                    'scope' => (string) $item->seller_commission_scope,
                    'calculation_type' => (string) $item->seller_commission_calculation_type,
                    'commissionable_amount' => (float) $item->seller_commissionable_amount,
                    'base_rate' => $item->seller_base_commission_rate !== null ? (float) $item->seller_base_commission_rate : null,
                    'base_fixed' => $item->seller_base_fixed_commission !== null ? (float) $item->seller_base_fixed_commission : null,
                    'base_commission' => (float) $item->seller_base_commission_amount,
                    'benefit_source_type' => $item->seller_commission_benefit_source_type,
                    'benefit_source_id' => $item->seller_commission_benefit_source_id,
                    'benefit_behavior' => (string) $item->seller_commission_benefit_behavior,
                    'benefit_value' => $item->seller_commission_benefit_value !== null ? (float) $item->seller_commission_benefit_value : null,
                    'benefit_adjustment' => (float) $item->seller_commission_adjustment_amount,
                    'final_rate' => $item->seller_final_commission_rate !== null ? (float) $item->seller_final_commission_rate : null,
                    'commission' => (float) $item->seller_commission_amount,
                    'seller_discount' => (float) $item->seller_discount_amount,
                    'platform_discount' => (float) $item->platform_discount_amount,
                    'net' => (float) $item->seller_net_amount,
                    'meta' => $item->seller_commission_meta ?? [],
                ]])
                ->all();
            $pending = $items->reject(fn (EcommerceOrderItem $item): bool => isset($existing[$item->id]));
            $newSnapshots = $this->commissions->snapshots($pending);
            $this->writeItemSnapshots($newSnapshots);
            $snapshots = $existing + $newSnapshots;
            $items = $items->filter(fn (EcommerceOrderItem $item): bool => isset($snapshots[$item->id]));
            if ($items->isEmpty()) {
                return;
            }
            $groups = $items->groupBy(fn (EcommerceOrderItem $item): int => $snapshots[$item->id]['seller_id']);
            $returned = $this->refundedReturnQuantities($order);
            $now = now();
            $rows = $groups->map(function (Collection $sellerItems, int|string $sellerId) use ($order, $now, $snapshots, $returned): array {
                $orderCancelled = $order->order_status === 'cancelled';
                // Units still on the order (not cancelled), and of those the units the customer returned for a refund.
                $keptQuantity = fn (EcommerceOrderItem $item): int => $orderCancelled ? 0 : max(0, (int) $item->quantity - (int) $item->cancelled_quantity);
                $returnedQuantity = fn (EcommerceOrderItem $item): int => min($keptQuantity($item), (int) ($returned[$item->id] ?? 0));
                $activeQuantity = $sellerItems->sum(fn (EcommerceOrderItem $item): int => $keptQuantity($item) - $returnedQuantity($item));
                $sellerReturned = $sellerItems->sum($returnedQuantity);
                $activeRatio = fn (EcommerceOrderItem $item): float => ($keptQuantity($item) - $returnedQuantity($item)) / max(1, (int) $item->quantity);

                return [
                    'order_id' => $order->id,
                    'seller_id' => (int) $sellerId,
                    'seller_order_number' => $order->order_number.'-S'.$sellerId,
                    'status' => $this->sellerStatus($order, $activeQuantity, $sellerReturned),
                    'currency' => $order->currency,
                    'items_subtotal' => round($sellerItems->sum(fn (EcommerceOrderItem $item): float => (float) $item->unit_price * ($keptQuantity($item) - $returnedQuantity($item))), 2),
                    'discount_total' => round($sellerItems->sum(fn (EcommerceOrderItem $item): float => (float) $item->discount_total * $activeRatio($item)), 2),
                    'grand_total' => $orderCancelled ? 0 : round($sellerItems->sum(fn (EcommerceOrderItem $item): float => max(
                        0,
                        (float) $item->line_total - (float) $item->cancelled_total
                            - (float) $item->line_total * $returnedQuantity($item) / max(1, (int) $item->quantity),
                    )), 2),
                    'commission_total' => round($sellerItems->sum(fn (EcommerceOrderItem $item): float => $snapshots[$item->id]['commission'] * $activeRatio($item)), 2),
                    'seller_net_total' => round($sellerItems->sum(fn (EcommerceOrderItem $item): float => $snapshots[$item->id]['net'] * $activeRatio($item)), 2),
                    'item_count' => $sellerItems->filter(fn (EcommerceOrderItem $item): bool => $keptQuantity($item) - $returnedQuantity($item) > 0)->count(),
                    'quantity_total' => $activeQuantity,
                    'placed_at' => $order->placed_at,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            })->values()->all();

            DB::table('seller_orders')->upsert(
                $rows,
                ['order_id', 'seller_id'],
                [
                    'status', 'currency', 'items_subtotal', 'discount_total', 'grand_total',
                    'commission_total', 'seller_net_total', 'item_count', 'quantity_total',
                    'placed_at', 'updated_at',
                ],
            );

            $sellerOrders = SellerOrder::query()
                ->where('order_id', $order->id)
                ->whereIn('seller_id', $groups->keys()->map(fn ($id): int => (int) $id))
                ->get(['id', 'seller_id'])
                ->keyBy('seller_id');

            foreach ($groups as $sellerId => $sellerItems) {
                $sellerOrder = $sellerOrders->get((int) $sellerId);
                if ($sellerOrder) {
                    DB::table('ecommerce_order_items')
                        ->whereIn('id', $sellerItems->pluck('id'))
                        ->update(['seller_order_id' => $sellerOrder->id]);
                }
            }
        });
    }

    /** @return array<int, int> order item id => units returned in completed, refunded returns */
    private function refundedReturnQuantities(EcommerceOrder $order): array
    {
        return DB::table('ecommerce_return_items')
            ->join('ecommerce_returns', 'ecommerce_returns.id', '=', 'ecommerce_return_items.return_id')
            ->where('ecommerce_returns.order_id', $order->id)
            ->where('ecommerce_returns.status', 'completed')
            ->where('ecommerce_returns.refunded_amount', '>', 0)
            ->groupBy('ecommerce_return_items.order_item_id')
            ->selectRaw('ecommerce_return_items.order_item_id, SUM(ecommerce_return_items.quantity) as returned')
            ->pluck('returned', 'order_item_id')
            ->map(fn ($quantity): int => (int) $quantity)
            ->all();
    }

    /** A seller's part shows its own returns; a seller whose items all stayed with the customer stays completed. */
    private function sellerStatus(EcommerceOrder $order, int $activeQuantity, int $returnedQuantity): string
    {
        if ($returnedQuantity > 0) {
            return $activeQuantity === 0 ? 'returned' : 'partially_returned';
        }
        if ($activeQuantity === 0) {
            return 'cancelled';
        }

        return in_array($order->order_status, ['partially_returned', 'returned'], true) ? 'completed' : $order->order_status;
    }

    /** @param array<int, array<string, mixed>> $snapshots */
    private function writeItemSnapshots(array $snapshots): void
    {
        foreach ($snapshots as $itemId => $snapshot) {
            DB::table('ecommerce_order_items')->where('id', $itemId)->update([
                'seller_id' => $snapshot['seller_id'],
                'seller_commission_rule_id' => $snapshot['rule_id'],
                'seller_commission_scope' => $snapshot['scope'],
                'seller_commission_calculation_type' => $snapshot['calculation_type'],
                'seller_commissionable_amount' => $snapshot['commissionable_amount'],
                'seller_base_commission_rate' => $snapshot['base_rate'],
                'seller_base_fixed_commission' => $snapshot['base_fixed'],
                'seller_base_commission_amount' => $snapshot['base_commission'],
                'seller_commission_benefit_source_type' => $snapshot['benefit_source_type'],
                'seller_commission_benefit_source_id' => $snapshot['benefit_source_id'],
                'seller_commission_benefit_behavior' => $snapshot['benefit_behavior'],
                'seller_commission_benefit_value' => $snapshot['benefit_value'],
                'seller_commission_adjustment_amount' => $snapshot['benefit_adjustment'],
                'seller_final_commission_rate' => $snapshot['final_rate'],
                'seller_commission_amount' => $snapshot['commission'],
                'seller_discount_amount' => $snapshot['seller_discount'],
                'platform_discount_amount' => $snapshot['platform_discount'],
                'seller_net_amount' => $snapshot['net'],
                'seller_commission_meta' => json_encode($snapshot['meta'], JSON_THROW_ON_ERROR),
            ]);
        }
    }
}
