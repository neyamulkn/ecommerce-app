<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EcommerceProductBundle extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['required_items' => 'integer', 'allow_repeated_items' => 'boolean'];

    public function items(): HasMany
    {
        return $this->hasMany(EcommerceProductBundleItem::class, 'bundle_id')->orderBy('sort_order');
    }
}
