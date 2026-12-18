<?php

namespace App\Services;

use App\Contracts\PublicSettingsProvider;
use App\Models\Currency;
use App\Models\Language;
use App\Models\Menu;
use App\Models\SiteSetting;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;

class FrontendSettingsService
{
    public function __construct(
        private readonly MenuService $menus,
        private readonly CustomerPortalSettingsService $customerPortalSettings,
    ) {}

    public function all(?string $lang = null): array
    {
        $lang ??= defaultLang();
        $settingsVersion = CacheManagementService::version('settings');
        $translationsVersion = CacheManagementService::version('translations');

        $settings = Cache::remember(
            "frontend:settings:bundle:{$settingsVersion}:{$lang}",
            now()->addDay(),
            fn (): array => $this->enrich(
                $this->baseSettings($lang),
                $settingsVersion,
                $translationsVersion
            )
        );

        // Translation edits must not create a new, large settings bundle. Only the
        // tiny version marker changes so browsers can invalidate their own cache.
        data_set($settings, '_cache_versions.settings', $settingsVersion);
        data_set($settings, '_cache_versions.translations', $translationsVersion);

        return $settings;
    }

    private function baseSettings(string $lang): array
    {
        $cacheKey = "site_settings_all_{$lang}";

        return Cache::rememberForever($cacheKey, function () use ($lang): array {
            return SiteSetting::query()
                ->whereIn('key', ['site_settings', 'branding_settings', 'theme_settings', 'seo_settings', 'social_settings', 'analytics_settings', 'default_language'])
                ->where(function ($query) use ($lang) {
                    $query->where('lang', $lang)->orWhereNull('lang');
                })
                ->get()
                ->groupBy('key')
                ->map(function ($items) use ($lang) {
                    $localized = $items->firstWhere('lang', $lang);

                    return $localized ? $localized->value : $items->first()->value;
                })
                ->toArray();
        });
    }

    public function enrich(
        array $settings,
        ?string $settingsVersion = null,
        ?string $translationsVersion = null
    ): array {
        $currencies = $this->activeCurrencies();
        $settings['application_timezone'] = config('app.timezone', 'UTC');
        $settings['default_currency'] = $this->defaultCurrency($settings, $currencies);
        $settings['currencies'] = $currencies;
        $settings['customer_portal'] = $this->customerPortalSettings->publicConfig();
        $settings['languages'] = $this->activeLanguages();
        $settings['menus'] = [
            Menu::LOCATION_HEADER_PRIMARY => $this->menus->publicByLocation(Menu::LOCATION_HEADER_PRIMARY),
            Menu::LOCATION_HEADER_TOP => $this->menus->publicByLocation(Menu::LOCATION_HEADER_TOP),
        ];
        // Module settings for visitors (e.g. Ecommerce product card); see PublicSettingsProvider.
        foreach (app()->tagged(PublicSettingsProvider::TAG) as $provider) {
            $settings = array_replace($settings, $provider->publicSettings());
        }
        $settings['_cache_versions'] = array_replace(
            is_array($settings['_cache_versions'] ?? null) ? $settings['_cache_versions'] : [],
            [
                'settings' => $settingsVersion ?? CacheManagementService::version('settings'),
                'translations' => $translationsVersion ?? CacheManagementService::version('translations'),
            ]
        );

        return $settings;
    }

    private function activeLanguages(): array
    {
        return Cache::rememberForever('frontend:reference:languages', fn (): array => Language::query()
            ->where('status', true)
            ->orderByDesc('is_default')
            ->orderBy('label')
            ->get(['code', 'label', 'rtl', 'is_default'])
            ->toArray());
    }

    private function defaultCurrency(array $settings, array $currencies): ?array
    {
        $code = strtoupper((string) Arr::get($settings, 'site_settings.currency', ''));

        return collect($currencies)->first(
            fn (array $currency): bool => $code !== ''
                ? $currency['code'] === $code
                : (bool) $currency['is_base']
        );
    }

    private function activeCurrencies(): array
    {
        return Cache::rememberForever('frontend:reference:currencies', fn (): array => Currency::query()
            ->active()
            ->orderByDesc('is_base')
            ->orderBy('code')
            ->get()
            ->map(fn (Currency $currency): array => $this->currencyPayload($currency))
            ->all());
    }

    public static function forgetReferenceData(): void
    {
        Cache::forget('frontend:reference:languages');
        Cache::forget('frontend:reference:currencies');
        CacheManagementService::touchSettingsVersion();
    }

    private function currencyPayload(Currency $currency): array
    {
        return [
            'id' => $currency->id,
            'code' => $currency->code,
            'name' => $currency->name,
            'symbol' => $currency->symbol,
            'symbol_position' => $currency->symbol_position,
            'decimal_places' => $currency->decimal_places,
            'decimal_separator' => $currency->decimal_separator,
            'thousand_separator' => $currency->thousand_separator,
            'is_base' => $currency->is_base,
            'status' => $currency->status,
        ];
    }
}
