<?php

namespace Modules\BusinessShowcase\Models;

use App\Models\Category;
use App\Models\Media;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessShowcaseProduct extends Model
{
    use SoftDeletes;

    protected $table = 'business_showcase_products';

    protected $fillable = [
        'category_id',
        'brand_id',
        'name',
        'slug',
        'sku',
        'model',
        'short_description',
        'description',
        'price',
        'show_price',
        'thumbnail',
        'video_type',
        'video_url',
        'status',
        'is_featured',
        'inquiry_mode',
        'inquiry_value',
        'meta_title',
        'meta_description',
        'published_at',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'show_price' => 'boolean',
        'is_featured' => 'boolean',
        'published_at' => 'datetime',
    ];

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function brand(): BelongsTo
    {
        return $this->belongsTo(BusinessShowcaseBrand::class, 'brand_id');
    }

    public function specifications(): HasMany
    {
        return $this->hasMany(BusinessShowcaseProductSpecification::class, 'product_id')
            ->orderBy('sort_order');
    }

    public function gallery(): MorphToMany
    {
        return $this->morphToMany(Media::class, 'mediable', 'mediables')
            ->wherePivot('collection', 'gallery')
            ->withPivot(['collection', 'alt_text', 'sort_order'])
            ->withTimestamps()
            ->orderBy('mediables.sort_order');
    }

    public function relatedProducts(): BelongsToMany
    {
        return $this->belongsToMany(
            self::class,
            'business_showcase_product_related',
            'product_id',
            'related_product_id'
        )->withPivot('sort_order')->withTimestamps()->orderByPivot('sort_order');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(BusinessShowcaseProductReview::class, 'product_id');
    }

    public function approvedReviews(): HasMany
    {
        return $this->reviews()->where('status', 'approved');
    }
}
