<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Location extends Model
{
    use SoftDeletes;

    public const TYPE_COUNTRY = 'country';

    public const TYPE_STATE = 'state';

    public const TYPE_DISTRICT = 'district';

    public const TYPE_CITY = 'city';

    public const TYPE_AREA = 'area';

    public const TYPES = [
        self::TYPE_COUNTRY,
        self::TYPE_STATE,
        self::TYPE_DISTRICT,
        self::TYPE_CITY,
        self::TYPE_AREA,
    ];

    protected $fillable = [
        'parent_id',
        'type',
        'name',
        'slug',
        'country_code',
        'postal_code',
        'timezone',
        'currency_code',
        'phone_code',
        'latitude',
        'longitude',
        'image',
        'banner_image',
        'is_featured',
        'supported_modules',
        'description',
        'sort_order',
        'status',
    ];

    protected $casts = [
        'latitude' => 'decimal:7',
        'longitude' => 'decimal:7',
        'is_featured' => 'boolean',
        'supported_modules' => 'array',
        'status' => 'boolean',
    ];

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id');
    }
}
