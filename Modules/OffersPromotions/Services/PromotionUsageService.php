<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\OffersPromotions\Models\Offer;

class PromotionUsageService
{
    public function consume(EcommerceOrder $order): void
    {
        $snapshot = data_get($order->metadata, 'promotion');
        $promotionId = (int) data_get($snapshot, 'id');
        if (! $promotionId || ! Schema::hasTable('offer_usages')) {
            return;
        }

        $promotion = Offer::query()->whereKey($promotionId)->lockForUpdate()->first();
        if (! $promotion || $promotion->status !== 'active') {
            return;
        }

        DB::table('offer_usages')->insertOrIgnore([
            'offer_id' => $promotionId,
            'customer_id' => $order->customer_id,
            'source_type' => 'ecommerce_order',
            'source_id' => $order->id,
            'quantity' => (int) $order->items()->sum('quantity'),
            'discount_amount' => (float) data_get($snapshot, 'discount_total', 0)
                + (float) data_get($snapshot, 'shipping_discount', 0)
                + (float) data_get($snapshot, 'cashback_amount', 0),
            'metadata' => json_encode(['order_number' => $order->order_number], JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function release(EcommerceOrder $order): void
    {
        if (! Schema::hasTable('offer_usages')) {
            return;
        }
        $this->usageQuery($order)->whereNull('released_at')
            ->update(['released_at' => now(), 'updated_at' => now()]);
    }

    public function releaseItems(EcommerceOrder $order, Collection $lines): void
    {
        if (! Schema::hasTable('offer_usages')) {
            return;
        }
        $usage = $this->usageQuery($order)->whereNull('released_at')->lockForUpdate()->first();
        if (! $usage) {
            return;
        }

        $quantity = (int) $lines->sum('quantity');
        $discount = $lines->sum(fn (array $line): float => round(
            (float) data_get($line['item']->pricing_snapshot, 'promotion_discount', 0)
                * (int) $line['quantity'] / max(1, (int) $line['item']->quantity),
            2,
        ));
        $remainingQuantity = max(0, (int) $usage->quantity - $quantity);
        DB::table('offer_usages')->where('id', $usage->id)->update([
            'quantity' => $remainingQuantity,
            'discount_amount' => max(0, round((float) $usage->discount_amount - $discount, 2)),
            'released_at' => $remainingQuantity === 0 ? now() : null,
            'updated_at' => now(),
        ]);
    }

    private function usageQuery(EcommerceOrder $order)
    {
        return DB::table('offer_usages')
            ->where('offer_id', (int) data_get($order->metadata, 'promotion.id'))
            ->where('source_type', 'ecommerce_order')
            ->where('source_id', $order->id);
    }
}
