<?php

namespace App\Services;

use App\Models\Language;
use App\Models\SiteSetting;
use App\Models\User;
use App\Services\Builder\BuilderBlockRegistryService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

class CacheManagementService
{
    private const LAST_RESET_PREFIX = 'cache_management_last_reset_';

    private const ALL_DOMAIN = 'all';

    // This is the single registry for cache domains shown in the admin UI.
    // For simple domains, adding a config entry is enough.
    // Only complex domains like translations/settings/sidebar need a custom reset method.
    private const DOMAIN_CONFIG = [
        'translations' => [
            'title' => 'Translations',
            'description' => 'Reset backend and frontend translation map caches after key, import, or auto-translate updates.',
            'version_key' => 'cache_version_translations',
            'reset_method' => 'resetTranslations',
            'reset_message' => 'Translation cache reset completed.',
            'output_message' => 'Translation caches were cleared for backend, frontend, and shared groups.',
            'browser_actions' => [
                ['type' => 'remove_local_storage_prefix', 'value' => 'backendTranslations:'],
                ['type' => 'remove_local_storage_prefix', 'value' => 'frontendTranslations:'],
                ['type' => 'dispatch_event', 'value' => 'backend-translations-cache-cleared'],
            ],
            'cache_keys' => [
                'map' => 'translations.map.%s.%s.%s',
                'prefix_index' => 'translations.map_prefixes.%s.%s',
            ],
            'ui' => [
                'icon' => 'languages',
                'accent_class' => 'bg-settings-brand hover:bg-settings-brand-deep',
            ],
        ],
        'settings' => [
            'title' => 'Site Settings',
            'description' => 'Reset public and protected site settings caches after general, media, or translation provider changes.',
            'version_key' => 'cache_version_settings',
            'reset_method' => 'resetSettings',
            'reset_message' => 'Settings cache reset completed.',
            'output_message' => 'Site settings caches were cleared.',
            'browser_actions' => [
                ['type' => 'remove_local_storage_key', 'value' => 'siteSettings'],
            ],
            'cache_keys' => [
                'setting_item' => 'setting_%s',
                'setting_group' => 'settings_%s',
                'settings_all' => 'site_settings_all_%s',
            ],
            'ui' => [
                'icon' => 'settings',
                'accent_class' => 'bg-settings-teal hover:bg-settings-brand',
            ],
        ],
        'sidebar' => [
            'title' => 'Sidebar & Access',
            'description' => 'Reset menu, module, role, and permission caches for backend navigation and access control.',
            'version_key' => 'sidebar_cache_version',
            'reset_method' => 'resetSidebar',
            'reset_message' => 'Sidebar and access cache reset completed.',
            'output_message' => 'Sidebar, module, role, and permission caches were cleared.',
            'browser_actions' => [
                ['type' => 'remove_local_storage_key', 'value' => 'sidebar_menus'],
                ['type' => 'dispatch_event', 'value' => 'backend:sidebar-refresh'],
            ],
            'cache_keys' => [
                'tree' => 'sidebar_data_tree',
                'enabled_modules' => 'enabled_module_slugs',
                'user_permissions' => 'user_permissions_%d',
                'user_sidebar' => 'sidebar_user_%d',
            ],
            'ui' => [
                'icon' => 'shield',
                'accent_class' => 'bg-emerald-600 hover:bg-emerald-700',
            ],
        ],
        'builder_sections' => [
            'title' => 'Builder Sections',
            'description' => 'Reset cached page builder section drafts stored in the admin browser.',
            'version_key' => 'cache_version_builder_sections',
            'reset_message' => 'Builder section cache reset completed.',
            'output_message' => 'Builder section browser cache was cleared.',
            'browser_actions' => [
                ['type' => 'remove_local_storage_key', 'value' => 'builder_sections'],
            ],
            'cache_keys' => [],
            'reset' => [
                'touch_version' => true,
            ],
            'ui' => [
                'icon' => 'sparkles',
                'accent_class' => 'bg-fuchsia-600 hover:bg-fuchsia-700',
            ],
        ],
        'builder_blocks' => [
            'title' => 'Builder Blocks',
            'description' => 'Reset enabled page builder module/addon source and component registry cache.',
            'version_key' => 'cache_version_builder_blocks',
            'reset_method' => 'resetBuilderBlocks',
            'reset_message' => 'Builder block cache reset completed.',
            'output_message' => 'Builder source registry cache was cleared.',
            'browser_actions' => [
                ['type' => 'dispatch_event', 'value' => 'backend:builder-blocks-refresh'],
            ],
            'cache_keys' => [],
            'ui' => [
                'icon' => 'blocks',
                'accent_class' => 'bg-indigo-600 hover:bg-indigo-700',
            ],
        ],
        'application' => [
            'title' => 'Application Runtime',
            'description' => 'Clear Laravel runtime caches such as config, route, view, and queue restart state.',
            'version_key' => 'cache_version_application',
            'reset_message' => 'Application cache reset completed.',
            'output_message' => null,
            'browser_actions' => [],
            'reset' => [
                'commands' => [
                    'cache:clear',
                    'config:clear',
                    'route:clear',
                    'view:clear',
                    'queue:restart',
                ],
                'touch_version' => true,
            ],
            'ui' => [
                'icon' => 'hard-drive',
                'accent_class' => 'bg-amber-500 hover:bg-amber-600',
            ],
        ],
        self::ALL_DOMAIN => [
            'title' => 'Full Reset',
            'description' => 'Run every managed cache reset in one operation when you want a full environment refresh.',
            'version_key' => null,
            'reset_message' => 'All managed caches were reset successfully.',
            'output_message' => 'All managed domain caches were cleared.',
            'browser_actions' => [
                ['type' => 'remove_local_storage_prefix', 'value' => 'backendTranslations:'],
                ['type' => 'remove_local_storage_prefix', 'value' => 'frontendTranslations:'],
                ['type' => 'dispatch_event', 'value' => 'backend-translations-cache-cleared'],
                ['type' => 'remove_local_storage_key', 'value' => 'siteSettings'],
                ['type' => 'remove_local_storage_key', 'value' => 'sidebar_menus'],
                ['type' => 'dispatch_event', 'value' => 'backend:sidebar-refresh'],
                ['type' => 'remove_local_storage_key', 'value' => 'builder_sections'],
                ['type' => 'dispatch_event', 'value' => 'backend:builder-blocks-refresh'],
            ],
            'ui' => [
                'icon' => 'sparkles',
                'accent_class' => 'bg-settings-brand-deep hover:bg-settings-brand',
            ],
        ],
    ];

    public static function supportedDomains(): array
    {
        return array_keys(self::DOMAIN_CONFIG);
    }

    public static function domainDefinitions(): array
    {
        return collect(self::DOMAIN_CONFIG)
            ->map(function (array $config, string $key) {
                return [
                    'key' => $key,
                    'title' => $config['title'],
                    'description' => $config['description'],
                    'browser_actions' => $config['browser_actions'] ?? [],
                    'ui' => $config['ui'] ?? null,
                ];
            })
            ->values()
            ->all();
    }

    public static function status(): array
    {
        $currentStore = (string) config('cache.default', 'file');
        $stores = array_keys((array) config('cache.stores', []));
        $health = self::storeHealth($currentStore);
        $canReadMarkers = $health['status'] === 'healthy';
        $versions = [];
        $lastReset = [];

        foreach (self::DOMAIN_CONFIG as $domain => $config) {
            if (! empty($config['version_key'])) {
                $versions[$domain] = $canReadMarkers ? self::safeCacheGet($config['version_key']) : null;
            }

            $lastReset[$domain] = $canReadMarkers
                ? self::safeCacheGet(self::LAST_RESET_PREFIX.$domain)
                : null;
        }

        return [
            'current_store' => $currentStore,
            'current_driver' => (string) config("cache.stores.{$currentStore}.driver", $currentStore),
            'storage_location' => self::storageLocation($currentStore),
            'configured_stores' => $stores,
            'health' => $health,
            'domains' => self::domainDefinitions(),
            'versions' => $versions,
            'last_reset' => $lastReset,
        ];
    }

    public static function resetDomain(string $domain): array
    {
        $domain = array_key_exists($domain, self::DOMAIN_CONFIG) ? $domain : self::ALL_DOMAIN;
        $resetAt = now();
        $resetDomains = $domain === self::ALL_DOMAIN
            ? array_keys(self::DOMAIN_CONFIG)
            : [$domain];
        $output = $domain === self::ALL_DOMAIN
            ? [self::DOMAIN_CONFIG[self::ALL_DOMAIN]['output_message']]
            : [];

        foreach ($resetDomains as $currentDomain) {
            if ($currentDomain === self::ALL_DOMAIN) {
                continue;
            }

            $output = array_merge($output, self::runReset($currentDomain));
        }

        foreach ($resetDomains as $resetDomain) {
            try {
                Cache::put(self::LAST_RESET_PREFIX.$resetDomain, $resetAt->toIso8601String(), now()->addDays(7));
            } catch (Throwable) {
                // The reset itself may repair a broken cache store. Missing a
                // non-critical timestamp must not hide a successful reset.
            }
        }

        return [
            'domain' => $domain,
            'message' => self::DOMAIN_CONFIG[$domain]['reset_message'] ?? self::DOMAIN_CONFIG[self::ALL_DOMAIN]['reset_message'],
            'output' => array_values(array_filter($output)),
            'status' => self::status(),
        ];
    }

    public static function clearTranslationCaches(): void
    {
        $groups = ['backend', 'frontend', 'shared'];
        $locales = Language::query()->pluck('code')->filter()->map(fn ($locale) => strtolower(trim((string) $locale)))->all();
        $locales = array_values(array_unique(array_filter(array_merge($locales, ['en', defaultLang()]))));

        foreach ($locales as $locale) {
            foreach ($groups as $group) {
                Cache::forget(self::cacheKey('translations', 'map', $locale, $group, 'all'));

                // Prefix caches are stored separately, so we clear the index first
                // and then remove every derived prefix cache under that locale/group.
                foreach (Cache::get(self::cacheKey('translations', 'prefix_index', $locale, $group), []) as $prefix) {
                    Cache::forget(self::cacheKey('translations', 'map', $locale, $group, 'prefix.'.md5($prefix)));
                }

                Cache::forget(self::cacheKey('translations', 'prefix_index', $locale, $group));
            }
        }

        self::touchVersion('translations');
    }

    public static function clearSettingsCaches(): void
    {
        $keys = SiteSetting::query()->distinct()->pluck('key')->filter()->all();
        $langs = SiteSetting::query()->distinct()->pluck('lang')->filter()->all();

        foreach ($keys as $key) {
            Cache::forget(self::cacheKey('settings', 'setting_item', $key));
            Cache::forget(self::cacheKey('settings', 'setting_group', $key));
        }

        foreach (array_unique(array_merge($langs, [defaultLang(), 'en'])) as $lang) {
            Cache::forget(self::cacheKey('settings', 'settings_all', $lang));
            Cache::forget("site_settings_protected_{$lang}");
        }

        self::touchVersion('settings');
    }

    public static function touchTranslationsVersion(): void
    {
        self::touchVersion('translations');
    }

    public static function version(string $domain): string
    {
        $versionKey = self::DOMAIN_CONFIG[$domain]['version_key'] ?? null;

        if (! $versionKey) {
            return '1';
        }

        // A fresh marker after a cache clear, so browsers holding the old copy ("1") still refresh.
        return (string) Cache::rememberForever($versionKey, fn (): string => now()->format(DATE_RFC3339_EXTENDED));
    }

    public static function touchSettingsVersion(): void
    {
        self::touchVersion('settings');
    }

    public static function refreshSidebarAccessCache(?int $userId = null): void
    {
        Cache::forget(self::cacheKey('sidebar', 'tree'));

        if ($userId) {
            Cache::forget(self::cacheKey('sidebar', 'user_permissions', $userId));
            Cache::forget(self::cacheKey('sidebar', 'user_sidebar', $userId));
        } else {
            User::query()->select('id')->chunk(500, function ($users) {
                foreach ($users as $user) {
                    Cache::forget(self::cacheKey('sidebar', 'user_permissions', $user->id));
                    Cache::forget(self::cacheKey('sidebar', 'user_sidebar', $user->id));
                }
            });
        }

        self::touchVersion('sidebar');
    }

    private static function runArtisanCommands(array $commands): array
    {
        $output = [];

        foreach ($commands as $command) {
            $exitCode = Artisan::call($command);
            $result = trim(Artisan::output());

            if ($exitCode !== 0) {
                throw new \RuntimeException("The [{$command}] maintenance command failed.");
            }

            if ($result !== '') {
                $output[] = $result;
            }
        }

        return $output;
    }

    private static function safeCacheGet(string $key): mixed
    {
        try {
            return Cache::get($key);
        } catch (Throwable) {
            return null;
        }
    }

    private static function storeHealth(string $store): array
    {
        $probeKey = 'cache_management_probe_'.Str::uuid();

        try {
            $repository = Cache::store($store);
            $repository->put($probeKey, 'ready', 10);
            $ready = $repository->get($probeKey) === 'ready';
            $repository->forget($probeKey);

            return [
                'status' => $ready ? 'healthy' : 'warning',
                'message' => $ready
                    ? 'The active cache provider is responding correctly.'
                    : 'The provider responded, but the read/write health check did not complete.',
            ];
        } catch (Throwable) {
            return [
                'status' => 'unavailable',
                'message' => 'The active cache provider is unavailable. Verify its server configuration.',
            ];
        }
    }

    private static function storageLocation(string $store): string
    {
        return match ((string) config("cache.stores.{$store}.driver", $store)) {
            'file' => 'Application storage',
            'database' => 'Database cache table',
            'redis' => 'Shared Redis service',
            'memcached' => 'Memcached service',
            'dynamodb' => 'Amazon DynamoDB',
            default => 'Application runtime',
        };
    }

    private static function cacheKeyPattern(string $domain, string $key): string
    {
        return self::DOMAIN_CONFIG[$domain]['cache_keys'][$key] ?? '';
    }

    private static function cacheKey(string $domain, string $key, mixed ...$values): string
    {
        $pattern = self::cacheKeyPattern($domain, $key);

        if ($pattern === '') {
            return '';
        }

        return empty($values) ? $pattern : sprintf($pattern, ...$values);
    }

    private static function touchVersion(string $domain): void
    {
        $versionKey = self::DOMAIN_CONFIG[$domain]['version_key'] ?? null;

        if (! $versionKey) {
            return;
        }

        // Browsers cannot be force-cleared remotely, so we bump a version marker.
        // Clients can compare that version and refresh their own local cache safely.
        // Millisecond precision: two saves in the same second must not share a version (and a cached bundle).
        Cache::forever($versionKey, now()->format(DATE_RFC3339_EXTENDED));
    }

    private static function runReset(string $domain): array
    {
        $method = self::DOMAIN_CONFIG[$domain]['reset_method'] ?? null;

        if ($method && method_exists(self::class, $method)) {
            return array_values(array_filter((array) self::{$method}()));
        }

        return self::runConfiguredReset($domain);
    }

    private static function runConfiguredReset(string $domain): array
    {
        $config = self::DOMAIN_CONFIG[$domain] ?? [];
        $resetConfig = $config['reset'] ?? [];

        // Simple domains can be fully configured from DOMAIN_CONFIG without a
        // custom reset method. Complex domains still use explicit methods above.
        foreach ($resetConfig['forget'] ?? [] as $cacheKeyName) {
            Cache::forget(self::cacheKey($domain, $cacheKeyName));
        }

        $output = [];

        if (! empty($resetConfig['commands']) && is_array($resetConfig['commands'])) {
            $output = array_merge($output, self::runArtisanCommands($resetConfig['commands']));
        }

        if (($resetConfig['touch_version'] ?? true) && ! empty($config['version_key'])) {
            self::touchVersion($domain);
        }

        return array_values(array_filter([
            ...$output,
            $config['output_message'] ?? null,
        ]));
    }

    private static function resetTranslations(): array
    {
        self::clearTranslationCaches();

        return [self::DOMAIN_CONFIG['translations']['output_message']];
    }

    private static function resetSettings(): array
    {
        self::clearSettingsCaches();

        return [self::DOMAIN_CONFIG['settings']['output_message']];
    }

    private static function resetSidebar(): array
    {
        self::refreshSidebarAccessCache();

        return [self::DOMAIN_CONFIG['sidebar']['output_message']];
    }

    private static function resetBuilderBlocks(): array
    {
        BuilderBlockRegistryService::clearCache();
        self::touchVersion('builder_blocks');

        return [self::DOMAIN_CONFIG['builder_blocks']['output_message']];
    }
}
