<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use App\Support\PublicCache;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Review extends Model
{
    use HasOptionalMorphTo, SoftDeletes;

    protected static function booted(): void
    {
        // Approving, hiding or deleting a review changes the cached public review lists.
        static::saved(fn () => PublicCache::flush('reviews'));
        static::deleted(fn () => PublicCache::flush('reviews'));
    }

    protected $fillable = [
        'module_key',
        'reviewable_type',
        'reviewable_id',
        'user_id',
        'name',
        'email',
        'title',
        'rating',
        'breakdown',
        'comment',
        'is_verified',
        'helpful_count',
        'source',
        'ip_address',
        'user_agent',
        'approved_by',
        'approved_at',
        'replied_by',
        'replied_at',
        'reply',
        'status',
        'meta',
    ];

    protected $casts = [
        'breakdown' => 'array',
        'is_verified' => 'boolean',
        'helpful_count' => 'integer',
        'approved_at' => 'datetime',
        'replied_at' => 'datetime',
        'meta' => 'array',
    ];

    public function reviewable(): MorphTo
    {
        return $this->morphTo();
    }

    public function images(): MorphToMany
    {
        return $this->morphToMany(Media::class, 'mediable', 'mediables')
            ->wherePivot('collection', 'review_images')
            ->where('visibility', 'public')
            ->withPivot(['collection', 'sort_order'])
            ->withTimestamps()
            ->orderBy('mediables.sort_order');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function repliedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'replied_by');
    }
}
