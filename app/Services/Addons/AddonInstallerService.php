<?php

namespace App\Services\Addons;

use App\Models\InstalledPackage;
use App\Models\Module;
use App\Models\Permission;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\CacheManagementService;
use App\Services\Packages\PackageStatusService;
use App\Services\Packages\RuntimePackageAssetService;
use App\Services\Translations\TranslationFileSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class AddonInstallerService
{
    public function __construct(
        private readonly AddonDiscoveryService $discovery,
        private readonly TranslationFileSeeder $translations,
        private readonly RuntimePackageAssetService $runtimeAssets,
        private readonly PackageStatusService $packageStatus,
    ) {}

    public function install(string $slug, string $source = 'local'): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $this->ensureAppVersionCompatible($manifest);
        $this->ensureDependenciesEnabled($manifest);
        $this->runMigrations($manifest);
        $this->runtimeAssets->publishAddon($manifest);
        $addon = DB::transaction(function () use ($manifest, $source) {
            $addon = InstalledPackage::firstOrNew(['slug' => $manifest['slug']]);
            $isFirstInstall = $addon->installed_at === null;
            $addon->fill([
                'package_type' => InstalledPackage::TYPE_ADDON,
                'name' => $manifest['name'],
                'version' => $manifest['version'],
                'provider' => $manifest['provider'],
                'status' => InstalledPackage::STATUS_ENABLED,
                'scope' => $manifest['scope'],
                'module_slug' => $manifest['module_slug'],
                'type' => $manifest['type'],
                'source' => $source,
                'sort_order' => (int) ($manifest['sort_order'] ?? 100),
                'dependencies' => $manifest['dependencies'],
                'metadata' => $manifest['metadata'] ?? [],
                'installed_at' => $addon->installed_at ?? now(),
                'enabled_at' => now(),
                'disabled_at' => null,
                'uninstalled_at' => null,
                'last_updated_at' => now(),
            ]);
            $addon->save();

            $this->seedTranslations($manifest);
            if ($isFirstInstall) {
                $this->runSeeders($manifest);
            }
            $this->syncMenu($manifest, true);
            $this->syncPermissions($manifest, true);
            CacheManagementService::refreshSidebarAccessCache();

            return $addon->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();

        return $addon;
    }

    public function enable(string $slug): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $this->ensureDependenciesEnabled($manifest);
        $this->runtimeAssets->publishAddon($manifest);
        $existingAddon = InstalledPackage::query()
            ->where('slug', $manifest['slug'])
            ->first();

        $this->ensureAuthorityEntitlementActive($existingAddon);

        if (! $existingAddon || $existingAddon->status === InstalledPackage::STATUS_UNINSTALLED) {
            return $this->install($manifest['slug'], $existingAddon?->source ?? (string) ($manifest['source_type'] ?? 'local'));
        }

        $addon = DB::transaction(function () use ($manifest): InstalledPackage {
            $addon = $this->installedAddon($manifest['slug']);
            $addon->update([
                'status' => InstalledPackage::STATUS_ENABLED,
                'enabled_at' => now(),
                'disabled_at' => null,
            ]);

            $this->syncMenu($manifest, true);
            $this->syncPermissions($manifest, true);
            CacheManagementService::refreshSidebarAccessCache();

            return $addon->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();

        return $addon;
    }

    public function disable(string $slug): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);

        $addon = DB::transaction(function () use ($slug, $manifest): InstalledPackage {
            $addon = $this->installedAddon($slug);
            $addon->update([
                'status' => InstalledPackage::STATUS_DISABLED,
                'disabled_at' => now(),
            ]);

            $this->syncMenu($manifest, false);
            $this->syncPermissions($manifest, false);
            CacheManagementService::refreshSidebarAccessCache();

            return $addon->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();

        return $addon;
    }

    private function ensureAuthorityEntitlementActive(?InstalledPackage $addon): void
    {
        if ($addon === null || $addon->hasUsableEntitlement()) {
            return;
        }

        throw new RuntimeException('This addon entitlement is expired or no longer assigned.');
    }

    public function uninstall(string $slug, bool $deleteData = false): InstalledPackage
    {
        if ($deleteData) {
            throw new RuntimeException('Deleting addon business data is not available yet. Disable or uninstall while keeping data.');
        }

        $manifest = $this->discovery->manifest($slug);

        $addon = DB::transaction(function () use ($slug, $manifest): InstalledPackage {
            $addon = $this->installedAddon($slug);
            $addon->update([
                'status' => InstalledPackage::STATUS_UNINSTALLED,
                'disabled_at' => now(),
                'uninstalled_at' => now(),
            ]);

            $this->syncMenu($manifest, false);
            $this->syncPermissions($manifest, false);
            CacheManagementService::refreshSidebarAccessCache();

            return $addon->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();
        // The addon's own dist/ (what this was published from) is untouched, so a
        // later reinstall/enable republishes instantly with no rebuild needed.
        $this->runtimeAssets->unpublishAddon($slug);

        return $addon;
    }

    public function seedTranslations(array $manifest): int
    {
        return $this->translations->seedFromBasePaths([
            $manifest['path'].DIRECTORY_SEPARATOR.'Resources'.DIRECTORY_SEPARATOR.'lang',
            $manifest['path'].DIRECTORY_SEPARATOR.'resources'.DIRECTORY_SEPARATOR.'translations',
        ]);
    }

    private function runSeeders(array $manifest): void
    {
        $studly = basename((string) $manifest['path']) ?: Str::studly($manifest['slug']);
        $class = "Addons\\{$studly}\\Database\\Seeders\\DatabaseSeeder";

        if (! class_exists($class)) {
            return;
        }

        if (Artisan::call('db:seed', ['--class' => $class, '--force' => true]) !== 0) {
            throw new RuntimeException("Required setup data could not be installed for {$manifest['name']}.");
        }
    }

    private function syncMenu(array $manifest, bool $active): void
    {
        $menu = $manifest['menu'] ?? [];

        if (empty($menu)) {
            return;
        }

        // An addon whose screen opens elsewhere (e.g. as a drawer in Modules & Add-ons) can hide its
        // menu and sit under another menu, so its permissions stay grantable under that menu.
        $menuParent = isset($menu['parent'])
            ? Module::query()->where('slug', $menu['parent'])->first(['id', 'sidebar_group'])
            : null;

        $parent = Module::updateOrCreate(
            ['slug' => $menu['slug'] ?? $manifest['slug']],
            [
                'parent_id' => $menuParent?->id,
                'name' => $menu['name'] ?? $manifest['name'],
                'icon' => $menu['icon'] ?? ($manifest['metadata']['icon'] ?? 'Box'),
                'route' => $menu['route'] ?? null,
                'page' => $menu['page'] ?? null,
                'sort_order' => $menu['sort_order'] ?? 100,
                'module_for' => $menu['module_for'] ?? 'admin',
                'sidebar_group' => $menuParent ? $menuParent->sidebar_group : ($menu['sidebar_group'] ?? null),
                'is_active' => $active,
                'show_in_sidebar' => $active && ($menu['show_in_sidebar'] ?? true),
            ]
        );

        $childSlugs = [];

        foreach (array_values((array) ($menu['children'] ?? [])) as $index => $child) {
            $childSlugs[] = $child['slug'];

            Module::updateOrCreate(
                ['slug' => $child['slug']],
                [
                    'parent_id' => $parent->id,
                    'name' => $child['name'],
                    'icon' => $child['icon'] ?? 'Circle',
                    'route' => $child['route'] ?? '/'.Str::slug($child['slug']),
                    'page' => $child['page'] ?? null,
                    'sort_order' => $child['sort_order'] ?? $index + 1,
                    'module_for' => $menu['module_for'] ?? 'admin',
                    'sidebar_group' => $menu['sidebar_group'] ?? null,
                    'is_active' => $active,
                    'show_in_sidebar' => $active,
                ]
            );
        }

        $knownSlugs = array_values(array_filter([
            $parent->slug,
            ...$childSlugs,
        ]));

        $childrenQuery = Module::query()
            ->where(function ($query) use ($parent, $manifest): void {
                $query->where('parent_id', $parent->id)
                    ->orWhere('slug', $manifest['slug'])
                    ->orWhere('slug', 'like', $manifest['slug'].'-%');
            });

        if ($active && $knownSlugs !== []) {
            $childrenQuery->whereNotIn('slug', $knownSlugs);
        }

        $childrenQuery->update([
            'is_active' => false,
            'show_in_sidebar' => false,
        ]);
    }

    private function syncPermissions(array $manifest, bool $active): void
    {
        $permissionKeys = [];
        $moduleSlugs = array_values(array_filter([
            $manifest['menu']['slug'] ?? $manifest['slug'],
            ...array_column((array) ($manifest['menu']['children'] ?? []), 'slug'),
        ]));
        $modulesBySlug = Module::query()
            ->whereIn('slug', $moduleSlugs)
            ->get()
            ->keyBy('slug');

        foreach ((array) ($manifest['permissions'] ?? []) as $permissionData) {
            $permissionKey = $permissionData['permission_key'] ?? null;

            if (! $permissionKey) {
                continue;
            }

            $permissionKeys[] = $permissionKey;
            $moduleSlug = $permissionData['module_slug'] ?? $manifest['menu']['slug'] ?? $manifest['slug'];
            $module = $modulesBySlug[$moduleSlug] ?? null;

            if (! $module) {
                continue;
            }

            Permission::updateOrCreate(
                ['permission_key' => $permissionKey],
                [
                    'permission_key' => $permissionKey,
                    'module_id' => $module->id,
                    'name' => $permissionData['name'],
                    'action' => $permissionData['action'] ?? 'view',
                    'status' => $active,
                ]
            );
        }

        $moduleIds = Module::query()
            ->where(function ($query) use ($manifest, $moduleSlugs): void {
                $query->whereIn('slug', $moduleSlugs)
                    ->orWhere('slug', $manifest['slug'])
                    ->orWhere('slug', 'like', $manifest['slug'].'-%');
            })
            ->pluck('id');

        if ($moduleIds->isEmpty()) {
            return;
        }

        $permissionsQuery = Permission::query()->whereIn('module_id', $moduleIds);

        if ($active && $permissionKeys !== []) {
            $permissionsQuery->whereNotIn('permission_key', $permissionKeys);
        }

        $permissionsQuery->update(['status' => false]);
    }

    private function runMigrations(array $manifest): void
    {
        $migrationPath = $manifest['path'].DIRECTORY_SEPARATOR.'Database'.DIRECTORY_SEPARATOR.'Migrations';

        if (! File::isDirectory($migrationPath)) {
            return;
        }

        Artisan::call('migrate', [
            '--path' => str_replace(base_path().DIRECTORY_SEPARATOR, '', $migrationPath),
            '--force' => true,
        ]);
    }

    private function ensureDependenciesEnabled(array $manifest): void
    {
        $moduleDependencies = (array) data_get($manifest, 'dependencies.modules', []);

        if ($manifest['scope'] === 'module' && $manifest['module_slug']) {
            $moduleDependencies[] = $manifest['module_slug'];
        }

        foreach (array_unique(array_filter($moduleDependencies)) as $moduleSlug) {
            $module = InstalledPackage::query()
                ->modules()
                ->where('slug', $moduleSlug)
                ->first(['name', 'status']);

            if (! $module || ! $this->packageStatus->isRuntimeAllowed((string) $moduleSlug)) {
                $moduleName = $module?->name ?: Str::headline((string) $moduleSlug);
                $addonName = $manifest['name'] ?: Str::headline((string) $manifest['slug']);

                throw new RuntimeException(
                    "The {$moduleName} module must be installed and enabled before {$addonName} can be installed or enabled."
                );
            }
        }
    }

    private function installedAddon(string $slug): InstalledPackage
    {
        $addon = InstalledPackage::query()
            ->addons()
            ->where('slug', $slug)
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->first();

        if (! $addon) {
            throw new RuntimeException("Addon [{$slug}] is not installed.");
        }

        return $addon;
    }

    private function clearRouteCache(): void
    {
        Artisan::call('route:clear');
    }

    private function ensureAppVersionCompatible(array $manifest): void
    {
        $minimumVersion = trim((string) ($manifest['minimum_app_version'] ?? ''));

        if ($minimumVersion === '') {
            return;
        }

        $currentVersion = (string) site_settings('app_version', '1.0.0');

        if (version_compare(ltrim($currentVersion, 'vV'), ltrim($minimumVersion, 'vV'), '<')) {
            throw new RuntimeException("This addon requires app version {$minimumVersion} or newer. Current app version is {$currentVersion}.");
        }
    }
}
