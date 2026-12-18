<?php

namespace App\Services\Builder;

use App\Models\InstalledPackage;
use App\Services\Addons\AddonDiscoveryService;
use App\Services\Modules\ModuleDiscoveryService;
use App\Services\Packages\PackageStatusService;
use App\Services\Packages\RuntimePackageAssetService;
use App\Services\Theme\ActiveTheme;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Throwable;

class BuilderBlockRegistryService
{
    private const CACHE_KEY = 'builder_blocks.registry.sources.v2';

    public function __construct(
        private readonly ModuleDiscoveryService $modules,
        private readonly AddonDiscoveryService $addons,
        private readonly RuntimePackageAssetService $runtimePackages,
        private readonly PackageStatusService $packages,
    ) {}

    public function sources(): array
    {
        $sources = Cache::rememberForever(self::CACHE_KEY, function (): array {
            $modules = $this->enabledModules();
            $addons = $this->enabledAddons(collect($modules)->pluck('key')->all());

            return [
                'modules' => $modules,
                'addons' => $addons,
                // The main backend bundle only preloads 'backend' surface assets to keep
                // every non-builder admin page light. The Page Builder is reached via
                // client-side routing (no full page reload), so its own 'builder' surface
                // assets — e.g. an active theme's module widget overrides — must be fetched
                // and registered here on demand instead of relying on the initial request URL.
            ];
        });

        // Content-hashed filenames change whenever a package is rebuilt, while the
        // cached module/component discovery result can remain valid. Resolve package
        // assets per request so the builder never receives an obsolete asset URL.
        $sources['packages'] = $this->runtimePackages->activeAssets(null, 'builder');
        // Core/theme component files change with deployments and local development.
        // Resolve their keys per request so a forever-cached source list cannot hide a
        // newly added widget until an unrelated application cache clear is performed.
        $sources['allowedComponents'] = $this->componentKeysForSources(
            $sources['modules'] ?? [],
            $sources['addons'] ?? [],
        );

        return $sources;
    }

    public function componentKeys(): array
    {
        return $this->sources()['allowedComponents'] ?? [];
    }

    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    private function enabledModules(): array
    {
        return $this->packages->runtimePackages(InstalledPackage::TYPE_MODULE)
            ->sortBy('name')
            ->map(fn (array $module): array => [
                'key' => Str::slug($module['slug']),
                'name' => $module['name'] ?: Str::headline($module['slug']),
            ])
            ->values()
            ->all();
    }

    private function enabledAddons(array $enabledModuleKeys): array
    {
        return $this->packages->runtimePackages(InstalledPackage::TYPE_ADDON)
            ->sortBy('name')
            ->map(fn (array $addon): array => [
                'key' => Str::slug($addon['slug']),
                'name' => $addon['name'] ?: Str::headline($addon['slug']),
                'scope' => $addon['scope'],
                'moduleKey' => $addon['module_slug'] ? Str::slug($addon['module_slug']) : null,
            ])
            ->values()
            ->all();
    }

    private function componentKeysForSources(array $modules, array $addons): array
    {
        $activeTheme = ActiveTheme::key();
        $componentKeys = [
            ...$this->componentKeysFromPath(resource_path('js/backend/builder/widgets')),
            ...$this->componentKeysFromPath(resource_path('js/frontend/widgets')),
            'SectionLayout',
        ];

        if (Str::lower($activeTheme) !== 'default') {
            $componentKeys = [
                ...$componentKeys,
                ...$this->componentKeysFromPath(
                    resource_path("js/themes/{$activeTheme}/widgets")
                ),
                ...$this->pageWidgetComponentKeys(resource_path("js/themes/{$activeTheme}/pages")),
            ];
        }

        foreach ($modules as $module) {
            $moduleKey = $module['key'] ?? null;

            if (! $moduleKey) {
                continue;
            }

            $componentKeys = [
                ...$componentKeys,
                ...$this->componentKeysFromPath($this->modules->modulePath($moduleKey).'/Resources/js/backend/builder/widgets'),
                ...$this->componentKeysFromPath($this->modules->modulePath($moduleKey).'/Resources/js/frontend/widgets'),
            ];

            if (Str::lower($activeTheme) !== 'default') {
                $componentKeys = [
                    ...$componentKeys,
                    ...$this->componentKeysFromPath(
                        resource_path("js/themes/{$activeTheme}/modules/")
                        .basename($this->modules->modulePath($moduleKey))
                        .'/widgets'
                    ),
                ];
            }
        }

        foreach ($addons as $addon) {
            $addonKey = $addon['key'] ?? null;

            if (! $addonKey) {
                continue;
            }

            try {
                $componentKeys = [
                    ...$componentKeys,
                    ...$this->componentKeysFromPath($this->addons->addonPath($addonKey).'/Resources/js/backend/builder/widgets'),
                    ...$this->componentKeysFromPath($this->addons->addonPath($addonKey).'/Resources/js/frontend/widgets'),
                ];
            } catch (Throwable) {
                continue;
            }
        }

        return collect($componentKeys)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    /** Discover page-owned widgets without treating pages or their settings as widget types. */
    private function pageWidgetComponentKeys(string $pagesPath): array
    {
        if (! File::isDirectory($pagesPath)) {
            return [];
        }

        return collect(File::directories($pagesPath))
            ->flatMap(fn (string $directory): array => $this->componentKeysFromPath($directory.'/widgets'))
            ->values()
            ->all();
    }

    private function componentKeysFromPath(string $path): array
    {
        if (! File::isDirectory($path)) {
            return [];
        }

        return collect(File::files($path))
            ->filter(fn ($file): bool => $file->getExtension() === 'jsx')
            ->map(fn ($file): string => $file->getBasename('.jsx'))
            ->values()
            ->all();
    }
}
