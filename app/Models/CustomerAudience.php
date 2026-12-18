<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CustomerAudience extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'filters' => 'array',
        'estimated_count' => 'integer',
        'rules_version' => 'integer',
        'is_active' => 'boolean',
    ];

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(
            Customer::class,
            'customer_audience_members',
            'audience_id',
            'customer_id',
        )->withTimestamps();
    }
}
