<?php

namespace Modules\OffersPromotions\Models;

use Illuminate\Database\Eloquent\Model;

class OfferCondition extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['value' => 'decimal:2', 'configuration' => 'array'];
}
