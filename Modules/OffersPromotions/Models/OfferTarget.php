<?php

namespace Modules\OffersPromotions\Models;

use Illuminate\Database\Eloquent\Model;

class OfferTarget extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['is_exclusion' => 'boolean'];
}
