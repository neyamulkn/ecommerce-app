<?php

namespace Modules\BusinessShowcase\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessShowcaseProductReview extends Model
{
    use SoftDeletes;

    protected $table = 'business_showcase_product_reviews';

    protected $fillable = ['product_id', 'reviewer_name', 'reviewer_email', 'rating', 'review', 'status', 'approved_at'];

    protected $casts = ['rating' => 'integer', 'approved_at' => 'datetime'];

    public function product(): BelongsTo
    {
        return $this->belongsTo(BusinessShowcaseProduct::class, 'product_id');
    }
}
