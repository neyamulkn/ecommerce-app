<?php

namespace Modules\OffersPromotions\Models;

use Illuminate\Database\Eloquent\Model;

class OfferBenefit extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'value' => 'decimal:2', 'min_value' => 'decimal:2', 'max_value' => 'decimal:2',
        'seller_can_set_value' => 'boolean', 'configuration' => 'array',
    ];
}
