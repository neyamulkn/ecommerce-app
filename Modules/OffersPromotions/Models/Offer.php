<?php

namespace Modules\OffersPromotions\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Offer extends Model
{
    use SoftDeletes;

    protected $table = 'offers';

    protected $guarded = ['id'];

    protected $casts = [
        'discount_value' => 'decimal:2',
        'minimum_offer_price' => 'decimal:2',
        'maximum_offer_price' => 'decimal:2',
        'fixed_offer_price' => 'decimal:2',
        'participation_required' => 'boolean',
        'minimum_purchase' => 'decimal:2',
        'maximum_discount' => 'decimal:2',
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'priority' => 'integer',
        'allow_coupons' => 'boolean',
        'seller_participation' => 'boolean',
        'approval_required' => 'boolean',
        'settings' => 'array',
        'eligibility_rules' => 'array',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(OfferItem::class);
    }

    public function targets(): HasMany
    {
        return $this->hasMany(OfferTarget::class);
    }

    public function conditions(): HasMany
    {
        return $this->hasMany(OfferCondition::class);
    }

    public function benefits(): HasMany
    {
        return $this->hasMany(OfferBenefit::class);
    }
}
