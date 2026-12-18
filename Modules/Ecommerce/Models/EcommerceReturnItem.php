<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EcommerceReturnItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'refund_amount' => 'decimal:2',
        'restock' => 'boolean',
        'restocked_at' => 'datetime',
    ];

    public function returnRequest(): BelongsTo
    {
        return $this->belongsTo(EcommerceReturn::class, 'return_id');
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(EcommerceOrderItem::class, 'order_item_id');
    }

    /**
     * Units of each order item that came back in a completed, refunded return: they are no longer part of the
     * order the customer keeps or pays for (invoice, seller order, emails).
     *
     * @return array<int, int> order_item_id => quantity
     */
    public static function refundedQuantitiesForOrder(int $orderId): array
    {
        return static::query()
            ->join('ecommerce_returns', 'ecommerce_returns.id', '=', 'ecommerce_return_items.return_id')
            ->where('ecommerce_returns.order_id', $orderId)
            ->where('ecommerce_returns.status', 'completed')
            ->where('ecommerce_returns.refunded_amount', '>', 0)
            ->groupBy('ecommerce_return_items.order_item_id')
            ->selectRaw('ecommerce_return_items.order_item_id, SUM(ecommerce_return_items.quantity) as returned')
            ->pluck('returned', 'order_item_id')
            ->map(fn ($quantity): int => (int) $quantity)
            ->all();
    }
}
