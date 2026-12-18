<?php

namespace Modules\Marketing\Models;

use Illuminate\Database\Eloquent\Model;

class MarketingSuppression extends Model
{
    protected $guarded = [];

    protected $casts = [
        'unsubscribed_at' => 'datetime',
    ];
}
