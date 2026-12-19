<?php

namespace Modules\MultiVendor\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceShipment;

class SellerOrder extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'items_subtotal' => 'decimal:2',
            'discount_total' => 'decimal:2',
            'grand_total' => 'decimal:2',
            'commission_total' => 'decimal:2',
            'seller_net_total' => 'decimal:2',
            'shipping_earning' => 'decimal:2',
            'item_count' => 'integer',
            'quantity_total' => 'integer',
            'placed_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(EcommerceOrder::class, 'order_id');
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(Seller::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(EcommerceOrderItem::class, 'seller_order_id');
    }

    public function shipments(): HasMany
    {
        return $this->hasMany(EcommerceShipment::class, 'seller_order_id');
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(SellerLedgerEntry::class);
    }
}
