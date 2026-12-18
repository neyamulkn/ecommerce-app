<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerOrder;

/**
 * Small at-a-glance numbers for the seller portal home. Each block is included only when the member may see
 * that area, and every figure is one aggregate query, so the page stays fast as the shop grows.
 */
class SellerDashboardService
{
    private const OPEN_ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'ready_to_ship', 'partially_shipped'];

    private const OPEN_RETURN_STATUSES = ['requested', 'approved', 'received'];

    private const DEFAULT_LOW_STOCK = 5;

    public function __construct(
        private readonly SellerPermissionService $permissions,
    ) {}

    public function summary(Seller $seller, User $user): array
    {
        $can = fn (string $permission): bool => $this->permissions->allows($seller, $user, $permission);

        return [
            'orders' => $can('seller-orders-view') ? $this->orders($seller) : null,
            'returns' => $can('seller-returns-view') ? $this->returns($seller) : null,
            'products' => $can('seller-products-view') ? $this->products($seller) : null,
        ];
    }

    private function orders(Seller $seller): array
    {
        $monthStart = now(business_timezone())->startOfMonth()->utc();
        $totals = SellerOrder::query()
            ->where('seller_id', $seller->id)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw('SUM(CASE WHEN status IN ('.$this->placeholders(self::OPEN_ORDER_STATUSES).') THEN 1 ELSE 0 END) as open', self::OPEN_ORDER_STATUSES)
            ->selectRaw("SUM(CASE WHEN placed_at >= ? AND status <> 'cancelled' THEN 1 ELSE 0 END) as month_count", [$monthStart])
            ->selectRaw("SUM(CASE WHEN placed_at >= ? AND status <> 'cancelled' THEN grand_total ELSE 0 END) as month_sales", [$monthStart])
            ->selectRaw("SUM(CASE WHEN placed_at >= ? AND status <> 'cancelled' THEN seller_net_total ELSE 0 END) as month_earnings", [$monthStart])
            ->first();

        $recent = SellerOrder::query()
            ->where('seller_id', $seller->id)
            ->with('order:id,order_number,customer_name')
            ->latest('id')
            ->limit(5)
            ->get(['id', 'order_id', 'seller_order_number', 'status', 'currency', 'grand_total', 'quantity_total', 'placed_at'])
            ->map(fn (SellerOrder $order): array => [
                'id' => $order->id,
                'order_number' => $order->order?->order_number ?? $order->seller_order_number,
                'customer_name' => $order->order?->customer_name,
                'status' => $order->status,
                'currency' => $order->currency,
                'grand_total' => (float) $order->grand_total,
                'quantity_total' => (int) $order->quantity_total,
                'placed_at' => $order->placed_at?->toIso8601String(),
            ]);

        return [
            'total' => (int) $totals->total,
            'open' => (int) $totals->open,
            'month_count' => (int) $totals->month_count,
            'month_sales' => round((float) $totals->month_sales, 2),
            'month_earnings' => round((float) $totals->month_earnings, 2),
            'recent' => $recent,
        ];
    }

    private function returns(Seller $seller): array
    {
        return [
            'open' => EcommerceReturn::query()
                ->where('seller_id', $seller->id)
                ->whereIn('status', self::OPEN_RETURN_STATUSES)
                ->count(),
        ];
    }

    private function products(Seller $seller): array
    {
        $counts = EcommerceProduct::query()
            ->where('seller_id', $seller->id)
            ->selectRaw("SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published")
            ->selectRaw("SUM(CASE WHEN status <> 'published' THEN 1 ELSE 0 END) as unpublished")
            ->first();

        $threshold = 'COALESCE(%s.low_stock_threshold, ecommerce_products.low_stock_threshold, '.self::DEFAULT_LOW_STOCK.')';
        $lowStock = EcommerceProduct::query()
            ->where('seller_id', $seller->id)
            ->where('manage_stock', true)
            ->where(function ($query) use ($threshold): void {
                $query->whereExists(fn ($variants) => $variants->from('ecommerce_product_variants')
                    ->whereColumn('ecommerce_product_variants.product_id', 'ecommerce_products.id')
                    ->where('ecommerce_product_variants.is_active', true)
                    ->whereRaw('ecommerce_product_variants.stock <= '.sprintf($threshold, 'ecommerce_product_variants')))
                    ->orWhere(fn ($simple) => $simple
                        ->whereNotExists(fn ($variants) => $variants->from('ecommerce_product_variants')
                            ->whereColumn('ecommerce_product_variants.product_id', 'ecommerce_products.id'))
                        ->whereRaw('ecommerce_products.stock <= '.sprintf($threshold, 'ecommerce_products')));
            })
            ->count();

        return [
            'published' => (int) $counts->published,
            'unpublished' => (int) $counts->unpublished,
            'low_stock' => $lowStock,
        ];
    }

    private function placeholders(array $values): string
    {
        return implode(',', array_fill(0, count($values), '?'));
    }
}
