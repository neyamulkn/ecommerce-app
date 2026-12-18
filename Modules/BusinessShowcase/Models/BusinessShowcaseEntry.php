<?php

namespace Modules\BusinessShowcase\Models;

use App\Models\Media;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessShowcaseEntry extends Model
{
    use SoftDeletes;

    public const TYPES = ['services', 'projects', 'clients'];

    protected $table = 'business_showcase_entries';

    protected $fillable = [
        'entry_type',
        'title',
        'slug',
        'short_description',
        'content',
        'featured_image',
        'website_url',
        'started_at',
        'completed_at',
        'status',
        'is_featured',
        'sort_order',
        'meta_title',
        'meta_description',
        'extra_data',
    ];

    protected $casts = [
        'started_at' => 'date',
        'completed_at' => 'date',
        'is_featured' => 'boolean',
        'sort_order' => 'integer',
        'extra_data' => 'array',
    ];

    public function scopeOfType(Builder $query, string $type): Builder
    {
        return $query->where('entry_type', $type);
    }

    public function gallery(): MorphToMany
    {
        return $this->morphToMany(Media::class, 'mediable', 'mediables')
            ->wherePivot('collection', 'gallery')
            ->withPivot(['collection', 'alt_text', 'sort_order'])
            ->withTimestamps()
            ->orderBy('mediables.sort_order');
    }
}
