<?php

namespace App\Models;

use App\Support\MediaStorage;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MediaStorageProfile extends Model
{
    public const PUBLIC_LOCAL_SLUG = 'public-default';

    public const PUBLIC_S3_SLUG = 'public-s3';

    public const PRIVATE_LOCAL_SLUG = 'private-default';

    public const PURPOSE_PUBLIC = 'public';

    public const PURPOSE_PRIVATE = 'private';

    protected $fillable = [
        'name',
        'slug',
        'driver',
        'provider',
        'purpose',
        'configuration',
        'base_url',
        'is_default',
        'is_active',
        'is_read_only',
    ];

    protected $hidden = [
        'configuration',
    ];

    protected function casts(): array
    {
        return [
            'configuration' => 'encrypted:array',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'is_read_only' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saved(fn () => MediaStorage::flushCache());
        static::deleted(fn () => MediaStorage::flushCache());
    }

    public function media(): HasMany
    {
        return $this->hasMany(Media::class, 'storage_profile_id');
    }
}
