<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;
use Modules\OffersPromotions\Models\Offer;

class OfferDetailsReadService
{
    public function summary(Offer $offer, bool $sellerFeaturesEnabled): Offer
    {
        $items = DB::table('offer_items')
            ->where('offer_id', $offer->id)
            ->selectRaw("COUNT(DISTINCT CASE WHEN status = 'approved' THEN product_id END) as product_count")
            ->selectRaw("COUNT(DISTINCT CASE WHEN status = 'pending' THEN product_id END) as pending_product_count")
            ->selectRaw("COUNT(DISTINCT CASE WHEN status = 'rejected' THEN product_id END) as rejected_product_count")
            ->selectRaw('COUNT(DISTINCT CASE WHEN seller_id IS NOT NULL THEN seller_id END) as seller_count')
            ->first();

        $usage = DB::table('offer_usages')
            ->where('offer_id', $offer->id)
            ->where('source_type', 'ecommerce_order')
            ->whereNull('released_at')
            ->selectRaw('COUNT(DISTINCT source_id) as order_count')
            ->selectRaw('COALESCE(SUM(quantity), 0) as units_used')
            ->selectRaw('COALESCE(SUM(discount_amount), 0) as discount_total')
            ->first();

        $offer->setAttribute('product_count', (int) ($items->product_count ?? 0));
        $offer->setAttribute('pending_product_count', (int) ($items->pending_product_count ?? 0));
        $offer->setAttribute('rejected_product_count', (int) ($items->rejected_product_count ?? 0));
        $offer->setAttribute('seller_count', (int) ($items->seller_count ?? 0));
        $offer->setAttribute('order_count', (int) ($usage->order_count ?? 0));
        $offer->setAttribute('units_used', (int) ($usage->units_used ?? 0));
        $offer->setAttribute('discount_total', $usage->discount_total ?? 0);
        $offer->setAttribute(
            'seller_tab_enabled',
            $sellerFeaturesEnabled
                && $offer->participation_required
                && $offer->seller_participation,
        );

        return $offer;
    }

    public function sellers(Offer $offer, array $filters): CursorPaginator
    {
        return DB::table('offer_items as items')
            ->join('sellers', 'sellers.id', '=', 'items.seller_id')
            ->leftJoin('offer_item_usages as usages', function ($join): void {
                $join->on('usages.offer_item_id', '=', 'items.id')
                    ->whereNull('usages.released_at');
            })
            ->leftJoin('ecommerce_order_items as order_items', 'order_items.id', '=', 'usages.order_item_id')
            ->where('items.offer_id', $offer->id)
            ->whereNotNull('items.seller_id')
            ->when(filled($filters['search'] ?? null), fn ($query) => $query
                ->where('sellers.display_name', 'like', trim($filters['search']).'%'))
            ->when(filled($filters['status'] ?? null), fn ($query) => $query
                ->where('items.status', $filters['status']))
            ->groupBy('items.seller_id', 'sellers.display_name')
            ->selectRaw('items.seller_id, sellers.display_name as seller_name')
            ->selectRaw('COUNT(DISTINCT items.product_id) as product_count')
            ->selectRaw("COUNT(DISTINCT CASE WHEN items.status = 'approved' THEN items.product_id END) as approved_count")
            ->selectRaw("COUNT(DISTINCT CASE WHEN items.status = 'pending' THEN items.product_id END) as pending_count")
            ->selectRaw("COUNT(DISTINCT CASE WHEN items.status = 'rejected' THEN items.product_id END) as rejected_count")
            ->selectRaw('COUNT(DISTINCT order_items.order_id) as order_count')
            ->selectRaw('COALESCE(SUM(order_items.line_total), 0) as sales_total')
            ->orderBy('items.seller_id')
            ->cursorPaginate(min(100, max(1, (int) ($filters['per_page'] ?? 20))));
    }

}
