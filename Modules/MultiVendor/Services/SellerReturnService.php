<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\Ecommerce\Services\EcommerceReturnService;
use Modules\MultiVendor\Models\Seller;

class SellerReturnService
{
    public function __construct(
        private readonly SellerPortalSettings $settings,
        private readonly EcommerceReturnService $returns,
    ) {}

    public function paginate(Seller $seller, array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return EcommerceReturn::query()
            ->select([
                'id', 'order_id', 'seller_order_id', 'seller_id', 'return_number', 'status',
                'reason', 'requested_refund_amount', 'refunded_amount', 'requested_at',
            ])
            ->with('order:id,order_number,customer_name,currency')
            ->withCount('items')
            ->withSum('items as quantity_total', 'quantity')
            ->where('seller_id', $seller->id)
            ->when($search !== '', fn ($query) => $query->where(function ($nested) use ($search): void {
                $nested->where('return_number', 'like', $search.'%')
                    ->orWhereHas('order', fn ($order) => $order
                        ->where('order_number', 'like', $search.'%')
                        ->orWhere('customer_name', 'like', $search.'%'));
            }))
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->when(filled($filters['date_from'] ?? null), fn ($query) => $query->where('requested_at', '>=', $filters['date_from'].' 00:00:00'))
            ->when(filled($filters['date_to'] ?? null), fn ($query) => $query->where('requested_at', '<=', $filters['date_to'].' 23:59:59'))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function details(Seller $seller, EcommerceReturn $return): EcommerceReturn
    {
        $this->owned($seller, $return);

        return $return->load([
            'order:id,order_number,customer_name,customer_email,customer_phone,currency,shipping_address',
            'items' => fn ($query) => $query
                ->select(['id', 'return_id', 'order_item_id', 'quantity', 'refund_amount', 'condition', 'restock'])
                ->with('orderItem:id,product_name,sku,quantity,pricing_snapshot')
                ->orderBy('id'),
        ]);
    }

    public function transition(
        Seller $seller,
        EcommerceReturn $return,
        array $data,
        ?User $user,
    ): EcommerceReturn {
        $this->ensureSellerReturnsEnabled();
        $this->owned($seller, $return);

        $this->returns->transition(
            $return->order,
            $return,
            [
                'status' => $data['status'],
                'admin_note' => $data['note'] ?? null,
                'items' => $data['items'] ?? [],
            ],
            $user?->id,
            'seller',
        );

        return $this->details($seller, $return->refresh());
    }

    public function owned(Seller $seller, EcommerceReturn $return): EcommerceReturn
    {
        abort_unless((int) $return->seller_id === (int) $seller->id, 404);

        return $return;
    }

    private function ensureSellerReturnsEnabled(): void
    {
        if (! $this->settings->sellersManageReturns()) {
            throw ValidationException::withMessages([
                'return' => 'Returns are currently managed by the store admin.',
            ]);
        }
    }
}
