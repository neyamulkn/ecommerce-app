<?php

namespace Modules\Ecommerce\Models;

use App\Models\Concerns\HasInvoiceItems;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EcommerceOrderItem extends Model
{
    use HasInvoiceItems;

    public const MORPH_CLASS = 'ecommerce_order_item';

    protected $guarded = ['id'];

    public function getMorphClass(): string
    {
        return self::MORPH_CLASS;
    }

    protected $casts = [
        'variant_snapshot' => 'array',
        'pricing_snapshot' => 'array',
        'is_cancellable' => 'boolean',
        'is_returnable' => 'boolean',
        'return_window_days' => 'integer',
        'cancelled_quantity' => 'integer',
        'cancelled_total' => 'decimal:2',
        'seller_commissionable_amount' => 'decimal:2',
        'seller_base_commission_rate' => 'decimal:4',
        'seller_base_fixed_commission' => 'decimal:2',
        'seller_base_commission_amount' => 'decimal:2',
        'seller_commission_benefit_value' => 'decimal:4',
        'seller_commission_adjustment_amount' => 'decimal:2',
        'seller_final_commission_rate' => 'decimal:4',
        'seller_commission_amount' => 'decimal:2',
        'seller_discount_amount' => 'decimal:2',
        'platform_discount_amount' => 'decimal:2',
        'seller_net_amount' => 'decimal:2',
        'seller_commission_meta' => 'array',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(EcommerceOrder::class, 'order_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(EcommerceProduct::class, 'product_id');
    }

    public function shipmentItems(): HasMany
    {
        return $this->hasMany(EcommerceShipmentItem::class, 'order_item_id');
    }

    public function returnItems(): HasMany
    {
        return $this->hasMany(EcommerceReturnItem::class, 'order_item_id');
    }
}
