<?php

namespace Addons\EcommerceB2BWholesale\Models;

use App\Models\Category;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class B2BPricingRule extends Model
{
    use SoftDeletes;

    protected $table = 'b2b_pricing_rules';

    protected $fillable = [
        'name',
        'audience_type',
        'customer_group_id',
        'scope_type',
        'category_id',
        'adjustment_type',
        'tiers',
        'status',
        'created_by',
        'updated_by',
    ];

    protected $casts = [
        'tiers' => 'array',
    ];

    public function customerGroup(): BelongsTo
    {
        return $this->belongsTo(B2BCustomerGroup::class, 'customer_group_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
