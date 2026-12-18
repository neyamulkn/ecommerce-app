<?php

namespace Modules\MultiVendor\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SellerCommissionPriceBand extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'minimum_amount' => 'decimal:2',
            'maximum_amount' => 'decimal:2',
            'percentage_rate' => 'decimal:4',
            'fixed_amount' => 'decimal:2',
        ];
    }

    public function rule(): BelongsTo
    {
        return $this->belongsTo(SellerCommissionRule::class, 'commission_rule_id');
    }
}
