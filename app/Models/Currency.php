<?php

namespace App\Models;

use App\Services\FrontendSettingsService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Currency extends Model
{
    use SoftDeletes;

    public const STATUS_ACTIVE = 'active';
    public const STATUS_INACTIVE = 'inactive';

    protected $fillable = [
        'code',
        'name',
        'symbol',
        'symbol_position',
        'decimal_places',
        'decimal_separator',
        'thousand_separator',
        'is_base',
        'exchange_rate',
        'rate_source',
        'rate_updated_at',
        'status',
    ];

    protected $casts = [
        'decimal_places' => 'integer',
        'is_base' => 'boolean',
        'exchange_rate' => 'decimal:8',
        'rate_updated_at' => 'datetime',
    ];

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_ACTIVE);
    }

    protected static function booted(): void
    {
        static::saved(fn () => FrontendSettingsService::forgetReferenceData());
        static::deleted(fn () => FrontendSettingsService::forgetReferenceData());
        static::restored(fn () => FrontendSettingsService::forgetReferenceData());
    }
}
