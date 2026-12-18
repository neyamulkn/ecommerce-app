<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Support\Facades\DB;
use Modules\OffersPromotions\Models\Offer;

class OfferUsageReadService
{
    public function listing(Offer $offer, array $filters): array
    {
        $base = DB::table('offer_usages')
            ->where('offer_usages.offer_id', $offer->id)
            ->where('offer_usages.source_type', 'ecommerce_order')
            ->whereNull('offer_usages.released_at');

        $summary = empty($filters['cursor'])
            ? (clone $base)->selectRaw(
                'COUNT(*) as order_count, COALESCE(SUM(quantity), 0) as units_used, COALESCE(SUM(discount_amount), 0) as discount_total'
            )->first()
            : null;

        $paginator = (clone $base)
            ->leftJoin('ecommerce_orders', 'ecommerce_orders.id', '=', 'offer_usages.source_id')
            ->select([
                'offer_usages.id',
                'offer_usages.source_id as order_id',
                'offer_usages.quantity',
                'offer_usages.discount_amount',
                'offer_usages.created_at',
                'ecommerce_orders.order_number',
                'ecommerce_orders.order_status',
            ])
            ->orderByDesc('offer_usages.id')
            ->cursorPaginate(min(100, max(1, (int) ($filters['per_page'] ?? 20))));

        return [
            'paginator' => $paginator,
            'summary' => $summary ? [
                'order_count' => (int) $summary->order_count,
                'units_used' => (int) $summary->units_used,
                'discount_total' => $summary->discount_total,
            ] : null,
        ];
    }
}
