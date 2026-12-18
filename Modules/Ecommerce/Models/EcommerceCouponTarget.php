<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EcommerceCouponTarget extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'target_id' => 'integer',
        'is_exclusion' => 'boolean',
    ];

    public function coupon(): BelongsTo
    {
        return $this->belongsTo(EcommerceCoupon::class, 'coupon_id');
    }
}
