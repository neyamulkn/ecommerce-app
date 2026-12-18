<?php

namespace Modules\OffersPromotions\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class OfferItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'offer_price' => 'decimal:2',
        'discount_percentage' => 'decimal:2',
        'offer_quantity' => 'integer',
        'per_customer_limit' => 'integer',
        'variant_key' => 'integer',
        'approved_at' => 'datetime',
    ];

    public function offer(): BelongsTo
    {
        return $this->belongsTo(Offer::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(EcommerceProduct::class, 'product_id');
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(EcommerceProductVariant::class, 'variant_id');
    }
}
