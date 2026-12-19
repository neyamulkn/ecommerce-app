<?php

namespace Modules\Ecommerce\Models;

use App\Models\Location;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class EcommerceShippingZone extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'base_charge' => 'decimal:2',
        'included_weight' => 'decimal:2',
        'extra_charge' => 'decimal:2',
        'free_over' => 'decimal:2',
        'min_days' => 'integer',
        'max_days' => 'integer',
        'cod_allowed' => 'boolean',
        'is_fallback' => 'boolean',
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function locations(): BelongsToMany
    {
        return $this->belongsToMany(Location::class, 'ecommerce_shipping_zone_locations', 'zone_id', 'location_id');
    }
}
