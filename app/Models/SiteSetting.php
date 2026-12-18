<?php

namespace App\Models;

use App\Services\SiteSettingService;
use Illuminate\Database\Eloquent\Model;

class SiteSetting extends Model
{
    protected $fillable = [
        'key',
        'lang',
        'value',
        'type',
    ];

    protected $casts = [
        'value' => 'array',
    ];

    // Automatically clears cache when setting updates or deletes
    protected static function booted()
    {
        static::saved(function ($setting) {
            SiteSettingService::forgetCache($setting->key, $setting->lang);
        });

        static::deleted(function ($setting) {
            SiteSettingService::forgetCache($setting->key, $setting->lang);
        });
    }
}
