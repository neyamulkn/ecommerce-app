<?php

namespace Modules\MultiVendor\Models;

use App\Models\Category;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SellerCommissionRule extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'percentage_rate' => 'decimal:4',
            'fixed_amount' => 'decimal:2',
            'configuration' => 'array',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(Seller::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function priceBands(): HasMany
    {
        return $this->hasMany(SellerCommissionPriceBand::class, 'commission_rule_id')
            ->orderBy('minimum_amount');
    }
}
