<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceCustomerOrderService
{
    public function paginate(Customer $customer, array $filters): LengthAwarePaginator
    {
        return EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->withCount('items')
            ->when($filters['order_status'] ?? null, fn ($query, string $status) => $query->where('order_status', $status))
            ->latest('placed_at')
            ->paginate(min(30, max(5, (int) ($filters['per_page'] ?? 10))));
    }

    public function find(Customer $customer, int $orderId): EcommerceOrder
    {
        return EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->with([
                'items',
                'shipments.items',
                'activeInvoice.payments' => fn ($query) => $query->select([
                    'id', 'payment_no', 'original_payment_id', 'invoice_id', 'source_type', 'source_id',
                    'type', 'direction', 'amount', 'currency', 'method', 'status', 'reference_no',
                    'paid_at', 'created_at',
                ]),
                'activities' => fn ($query) => $query
                    ->where('visibility', 'customer')
                    ->limit(50),
            ])
            ->withCount('items')
            ->findOrFail($orderId);
    }

    public function findForAction(Customer $customer, int $orderId): EcommerceOrder
    {
        return EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->findOrFail($orderId);
    }

    public function summary(Customer $customer): array
    {
        $summary = EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN order_status IN ('pending', 'confirmed', 'processing', 'ready_to_ship', 'partially_shipped', 'shipped') THEN 1 ELSE 0 END) as active")
            ->selectRaw("SUM(CASE WHEN order_status IN ('completed', 'partially_returned', 'returned') THEN 1 ELSE 0 END) as completed")
            ->first();

        return [
            'total' => (int) ($summary?->total ?? 0),
            'active' => (int) ($summary?->active ?? 0),
            'completed' => (int) ($summary?->completed ?? 0),
        ];
    }
}
