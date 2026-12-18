<?php

namespace Addons\EcommerceB2BWholesale\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class B2BCustomerGroup extends Model
{
    use SoftDeletes;

    protected $table = 'b2b_customer_groups';

    protected $fillable = [
        'name', 'slug', 'description', 'assignment_method', 'filters', 'estimated_count',
        'status', 'sort_order',
    ];

    protected $casts = [
        'filters' => 'array',
        'estimated_count' => 'integer',
        'sort_order' => 'integer',
    ];

    public function customerProfiles(): HasMany
    {
        return $this->hasMany(B2BCustomerProfile::class, 'customer_group_id');
    }
}
