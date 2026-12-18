<?php

namespace App\Services;

use App\Models\Language;
use App\Models\SiteSetting;
use App\Support\MediaStorage;

class SiteSettingService
{
    public static function updateOrCreate($key, $value, $lang = null)
    {
        $setting = SiteSetting::updateOrCreate(
            ['key' => $key, 'lang' => $lang],
            ['value' => $value]
        );

        return (bool) $setting;
    }

    public static function forgetCache(string $key, ?string $lang = null): void
    {
        cache()->forget("setting_{$key}");
        cache()->forget("settings_{$key}");
        cache()->forget("site_settings_all_{$lang}");
        cache()->forget("site_settings_protected_{$lang}");
        $locales = $lang
            ? [$lang, app()->getLocale(), config('app.locale')]
            : Language::query()->pluck('code')->push(app()->getLocale())->push(config('app.locale'))->all();

        foreach (array_filter(array_unique($locales)) as $locale) {
            cache()->forget("site_settings_all_{$locale}");
            cache()->forget("site_settings_protected_{$locale}");
        }
        if ($key === 'media_settings') {
            MediaStorage::flushCache();
        }
        CacheManagementService::touchSettingsVersion();
    }
}
