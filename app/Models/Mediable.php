<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Mediable extends Model
{
    use HasOptionalMorphTo;

    protected $fillable = [
        'media_id',
        'collection',
        'alt_text',
        'sort_order',
    ];

    protected $appends = [
        'url',
    ];

    public function mediable(): MorphTo
    {
        return $this->morphTo();
    }

    public function media(): BelongsTo
    {
        return $this->belongsTo(Media::class);
    }

    public function getUrlAttribute(): ?string
    {
        if ($this->relationLoaded('media') && $this->media) {
            return $this->media->url;
        }

        if ($this->media_id && $this->media) {
            return $this->media->url;
        }

        return null;
    }
}
