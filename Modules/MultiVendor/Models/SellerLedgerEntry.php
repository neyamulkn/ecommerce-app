<?php

namespace Modules\MultiVendor\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceReturn;

class SellerLedgerEntry extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'gross_amount' => 'decimal:2',
            'commission_amount' => 'decimal:2',
            'metadata' => 'array',
            'available_at' => 'datetime',
            'occurred_at' => 'datetime',
        ];
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(Seller::class);
    }

    public function sellerOrder(): BelongsTo
    {
        return $this->belongsTo(SellerOrder::class);
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(EcommerceOrderItem::class, 'order_item_id');
    }

    public function returnRecord(): BelongsTo
    {
        return $this->belongsTo(EcommerceReturn::class, 'return_id');
    }

    public function payout(): BelongsTo
    {
        return $this->belongsTo(SellerPayout::class);
    }
}
