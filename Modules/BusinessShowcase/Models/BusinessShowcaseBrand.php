<?php

namespace Modules\BusinessShowcase\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessShowcaseBrand extends Model
{
    use SoftDeletes;

    protected $table = 'business_showcase_brands';

    protected $fillable = [
        'name',
        'slug',
        'logo',
        'description',
        'website_url',
        'status',
        'sort_order',
    ];

    protected $casts = [
        'status' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function products(): HasMany
    {
        return $this->hasMany(BusinessShowcaseProduct::class, 'brand_id');
    }
}
