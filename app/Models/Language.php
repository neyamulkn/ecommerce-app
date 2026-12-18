<?php
namespace App\Models;

use App\Services\FrontendSettingsService;
use Illuminate\Database\Eloquent\Model;

class Language extends Model
{
    protected $fillable = ['code', 'label', 'status', 'rtl', 'is_default'];

    protected $casts = [
        'status' => 'boolean',
        'rtl' => 'boolean',
        'is_default' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::saved(fn () => FrontendSettingsService::forgetReferenceData());
        static::deleted(fn () => FrontendSettingsService::forgetReferenceData());
    }
}
