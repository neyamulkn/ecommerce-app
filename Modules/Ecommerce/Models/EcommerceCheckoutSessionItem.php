<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EcommerceCheckoutSessionItem extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['configuration' => 'array'];

    public function session(): BelongsTo
    {
        return $this->belongsTo(EcommerceCheckoutSession::class, 'checkout_session_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(EcommerceProduct::class, 'product_id')->withTrashed();
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(EcommerceProductVariant::class, 'variant_id');
    }
}
