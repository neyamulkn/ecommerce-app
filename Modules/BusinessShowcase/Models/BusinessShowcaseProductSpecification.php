<?php

namespace Modules\BusinessShowcase\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BusinessShowcaseProductSpecification extends Model
{
    protected $table = 'business_showcase_product_specifications';

    protected $fillable = ['group_name', 'label', 'value', 'sort_order'];

    protected $casts = ['sort_order' => 'integer'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(BusinessShowcaseProduct::class, 'product_id');
    }
}
