<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class EcommerceCollection extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'image' => 'array',
        'rules' => 'array',
    ];

    public function products(): BelongsToMany
    {
        return $this->belongsToMany(
            EcommerceProduct::class,
            'ecommerce_collection_product',
            'collection_id',
            'product_id',
        )->withPivot('sort_order')->withTimestamps()->orderByPivot('sort_order');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 'active');
    }
}
