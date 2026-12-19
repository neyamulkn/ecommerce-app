<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Contracts\Pagination\CursorPaginator;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerOrder;

class SellerOrderService
{
    public function paginate(Seller $seller, array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return SellerOrder::query()
            ->select([
                'id', 'order_id', 'seller_id', 'seller_order_number', 'status', 'currency',
                'items_subtotal', 'discount_total', 'grand_total', 'shipping_earning', 'item_count', 'quantity_total', 'placed_at',
            ])
            ->with(['order:id,order_number,customer_name,payment_status,placed_at'])
            ->where('seller_id', $seller->id)
            ->when($search !== '', fn ($query) => $query->where(function ($nested) use ($search): void {
                $nested->where('seller_order_number', 'like', "%{$search}%")
                    ->orWhereHas('order', fn ($order) => $order
                        ->where('order_number', 'like', "%{$search}%")
                        ->orWhere('customer_name', 'like', "%{$search}%"));
            }))
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->when(filled($filters['payment_status'] ?? null), fn ($query) => $query->whereHas(
                'order',
                fn ($order) => $order->where('payment_status', $filters['payment_status'])
            ))
            ->when(filled($filters['date_from'] ?? null), fn ($query) => $query->where('placed_at', '>=', $filters['date_from'].' 00:00:00'))
            ->when(filled($filters['date_to'] ?? null), fn ($query) => $query->where('placed_at', '<=', $filters['date_to'].' 23:59:59'))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function details(Seller $seller, SellerOrder $sellerOrder): SellerOrder
    {
        $this->owned($seller, $sellerOrder);

        return $sellerOrder->load([
            'order:id,order_number,customer_name,customer_email,customer_phone,shipping_address,payment_status,payment_method,placed_at',
            'items' => fn ($query) => $query
                ->select([
                    'id', 'seller_order_id', 'product_id', 'variant_id', 'product_name', 'sku',
                    'variant_snapshot', 'quantity', 'regular_unit_price', 'unit_price',
                    'discount_total', 'line_total', 'pricing_snapshot', 'is_cancellable',
                    'cancelled_quantity', 'cancelled_total',
                ])
                ->orderBy('id'),
            'shipments' => fn ($query) => $query
                ->select([
                    'id', 'seller_order_id', 'shipment_number', 'status', 'courier_name',
                    'tracking_number', 'tracking_url', 'note', 'shipped_at', 'delivered_at', 'created_at',
                ])
                ->latest('id'),
        ]);
    }

    public function owned(Seller $seller, SellerOrder $sellerOrder): SellerOrder
    {
        abort_unless((int) $sellerOrder->seller_id === (int) $seller->id, 404);

        return $sellerOrder;
    }
}
