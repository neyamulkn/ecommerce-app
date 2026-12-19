<?php

namespace Modules\MultiVendor\Models;

use Illuminate\Database\Eloquent\Model;

class SellerShippingRate extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'base_charge' => 'decimal:2',
        'included_weight' => 'decimal:2',
        'extra_charge' => 'decimal:2',
        'free_over' => 'decimal:2',
        'min_days' => 'integer',
        'max_days' => 'integer',
    ];
}
