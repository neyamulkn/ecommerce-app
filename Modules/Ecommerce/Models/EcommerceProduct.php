<?php

namespace Modules\Ecommerce\Models;

use App\Models\Category;
use App\Models\Media;
use App\Models\Review;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class EcommerceProduct extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'tags' => 'array',
        'variation_attributes' => 'array',
        'specifications' => 'array',
        'extensions' => 'array',
        'manage_stock' => 'boolean',
        'allow_backorders' => 'boolean',
        'contains_battery' => 'boolean',
        'is_fragile' => 'boolean',
        'cod_allowed' => 'boolean',
        'is_featured' => 'boolean',
    ];

    public function thumbnailMedia(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'thumbnail_media_id');
    }

    public function gallery(): MorphToMany
    {
        return $this->morphToMany(Media::class, 'mediable', 'mediables')
            ->wherePivot('collection', 'gallery')
            ->withPivot(['collection', 'alt_text', 'sort_order'])
            ->withTimestamps()
            ->orderBy('mediables.sort_order');
    }

    public function getFeatureImageAttribute(): ?string
    {
        return $this->thumbnailMedia?->url;
    }

    /** Approved customer reviews (the shared core reviews table). */
    public function approvedReviews(): MorphMany
    {
        return $this->morphMany(Review::class, 'reviewable')->where('status', 'approved');
    }

    public function categories(): BelongsToMany
    {
        return $this->belongsToMany(Category::class, 'ecommerce_product_categories', 'product_id', 'category_id')
            ->withPivot('is_primary')
            ->withTimestamps();
    }

    public function variants(): HasMany
    {
        return $this->hasMany(EcommerceProductVariant::class, 'product_id')->orderBy('sort_order');
    }

    public function bundle(): HasOne
    {
        return $this->hasOne(EcommerceProductBundle::class, 'product_id');
    }

    public function collections(): BelongsToMany
    {
        return $this->belongsToMany(
            EcommerceCollection::class,
            'ecommerce_collection_product',
            'product_id',
            'collection_id',
        )->withPivot('sort_order')->withTimestamps();
    }
}
