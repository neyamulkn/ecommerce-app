<?php

namespace Modules\Marketing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class MarketingAudience extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected $casts = ['filters' => 'array', 'is_active' => 'boolean'];

    public function campaigns(): HasMany
    {
        return $this->hasMany(MarketingCampaign::class, 'audience_id');
    }
}
