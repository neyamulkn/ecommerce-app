<?php

namespace App\Services\Modules;

use App\Models\InstalledPackage;
use App\Models\Module;
use App\Models\Permission;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\CacheManagementService;
use App\Services\NotificationTemplateRegistryService;
use App\Services\Packages\PackageStatusService;
use App\Services\Packages\RuntimePackageAssetService;
use App\Services\Queue\QueueSettingsService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class ModuleInstallerService
{
    public function __construct(
        private readonly ModuleDiscoveryService $discovery,
        private readonly RuntimePackageAssetService $runtimeAssets,
        private readonly PackageStatusService $packageStatus,
        private readonly NotificationTemplateRegistryService $notificationTemplates,
        private readonly QueueSettingsService $queueSettings,
    ) {}

    public function install(string $slug, string $source = 'local'): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $this->ensureAppVersionCompatible($manifest);
        $this->ensureDependenciesInstalled($manifest);
        $this->runMigrations($manifest);
        $this->runtimeAssets->publishModule($manifest);
        $installedModule = DB::transaction(function () use ($manifest, $source) {
            $installedModule = InstalledPackage::firstOrNew(['slug' => $manifest['slug']]);
            $isFirstInstall = $installedModule->installed_at === null;
            $installedModule->fill([
                'package_type' => InstalledPackage::TYPE_MODULE,
                'name' => $manifest['name'],
                'version' => $manifest['version'],
                'provider' => $manifest['provider'],
                'status' => InstalledPackage::STATUS_ENABLED,
                'source' => $source,
                'sort_order' => (int) ($manifest['sort_order'] ?? 100),
                'dependencies' => $manifest['dependencies'],
                'metadata' => $manifest['metadata'] ?? [],
                'installed_at' => $installedModule->installed_at ?? now(),
                'enabled_at' => now(),
                'disabled_at' => null,
                'uninstalled_at' => null,
                'last_updated_at' => now(),
            ]);

            if (! $installedModule->exists || $installedModule->settings === null) {
                $installedModule->settings = $manifest['settings'];
            }

            $installedModule->save();

            $this->syncMenu($manifest, true);
            $this->syncMenu($manifest, true, 'seller_menu');
            $this->syncPermissions($manifest, true);
            if ($isFirstInstall) {
                $this->runSeeders($manifest);
            }
            $this->notificationTemplates->syncModule($manifest['slug'], $manifest['notification_templates'], true);
            CacheManagementService::refreshSidebarAccessCache();

            return $installedModule->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();
        $this->queueSettings->syncModuleFeatures($installedModule->slug);

        return $installedModule;
    }

    public function enable(string $slug): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $existingModule = InstalledPackage::query()
            ->where('slug', $manifest['slug'])
            ->first();

        $this->ensureAuthorityEntitlementActive($existingModule);

        if (! $existingModule || $existingModule->status === InstalledPackage::STATUS_UNINSTALLED) {
            return $this->install($manifest['slug'], $existingModule?->source ?? (string) ($manifest['source_type'] ?? 'local'));
        }

        $this->ensureDependenciesInstalled($manifest);

        $installedModule = DB::transaction(function () use ($manifest) {
            $installedModule = $this->installedModule($manifest['slug']);
            $installedModule->update([
                'version' => $manifest['version'],
                'status' => InstalledPackage::STATUS_ENABLED,
                'enabled_at' => now(),
                'disabled_at' => null,
            ]);

            $this->syncMenu($manifest, true);
            $this->syncMenu($manifest, true, 'seller_menu');
            $this->syncPermissions($manifest, true);
            CacheManagementService::refreshSidebarAccessCache();
            $this->notificationTemplates->syncModule($manifest['slug'], $manifest['notification_templates'], true);

            return $installedModule->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();
        $this->queueSettings->syncModuleFeatures($installedModule->slug);

        return $installedModule;
    }

    /**
     * Installs, or re-enables, every required module that is not running yet. Safe to call repeatedly.
     *
     * @return list<string> slugs that were installed or enabled
     */
    public function installRequired(): array
    {
        $changed = [];

        foreach ($this->discovery->requiredSlugs() as $slug) {
            $status = InstalledPackage::query()->where('slug', $slug)->value('status');

            if ($status === InstalledPackage::STATUS_ENABLED) {
                continue;
            }

            $status === InstalledPackage::STATUS_DISABLED ? $this->enable($slug) : $this->install($slug);
            $changed[] = $slug;
        }

        if ($changed !== []) {
            $this->packageStatus->forget();
        }

        return $changed;
    }

    public function disable(string $slug): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $this->ensureNotRequired($manifest);
        $this->ensureNoEnabledDependents($manifest);

        $installedModule = DB::transaction(function () use ($manifest) {
            $installedModule = $this->installedModule($manifest['slug']);
            $installedModule->update([
                'status' => InstalledPackage::STATUS_DISABLED,
                'disabled_at' => now(),
            ]);

            $this->syncMenu($manifest, false);
            $this->syncMenu($manifest, false, 'seller_menu');
            $this->syncPermissions($manifest, false);
            CacheManagementService::refreshSidebarAccessCache();
            $this->notificationTemplates->setModuleActive($manifest['slug'], false);

            return $installedModule->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();

        return $installedModule;
    }

    private function ensureNotRequired(array $manifest): void
    {
        if ($manifest['required'] ?? false) {
            throw new RuntimeException("{$manifest['name']} is a core feature and cannot be disabled or uninstalled.");
        }
    }

    private function ensureAuthorityEntitlementActive(?InstalledPackage $module): void
    {
        if ($module === null || $module->hasUsableEntitlement()) {
            return;
        }

        throw new RuntimeException('This module entitlement is expired or no longer assigned.');
    }

    public function uninstall(string $slug, bool $deleteData = false): InstalledPackage
    {
        if ($deleteData) {
            throw new RuntimeException('Deleting module business data is not available yet. Disable or uninstall while keeping data.');
        }

        $manifest = $this->discovery->manifest($slug);
        $this->ensureNotRequired($manifest);
        $this->ensureNoEnabledDependents($manifest);

        $installedModule = DB::transaction(function () use ($manifest) {
            $installedModule = $this->installedModule($manifest['slug']);
            $installedModule->update([
                'status' => InstalledPackage::STATUS_UNINSTALLED,
                'disabled_at' => now(),
                'uninstalled_at' => now(),
            ]);

            $this->syncMenu($manifest, false);
            $this->syncMenu($manifest, false, 'seller_menu');
            $this->syncPermissions($manifest, false);
            CacheManagementService::refreshSidebarAccessCache();
            $this->notificationTemplates->setModuleActive($manifest['slug'], false);

            return $installedModule->refresh();
        });

        $this->clearRouteCache();
        BuilderBlockRegistryService::clearCache();
        // The module's own dist/ (what this was published from) is untouched, so a
        // later reinstall/enable republishes instantly with no rebuild needed.
        $this->runtimeAssets->unpublishModule($manifest['slug']);

        return $installedModule;
    }

    private function runSeeders(array $manifest): void
    {
        $class = $this->moduleSeederClass($manifest);

        if (! class_exists($class)) {
            return;
        }

        $exitCode = Artisan::call('db:seed', [
            '--class' => $class,
            '--force' => true,
        ]);

        if ($exitCode !== 0) {
            throw new RuntimeException("Required setup data could not be installed for {$manifest['name']}.");
        }
    }

    private function moduleSeederClass(array $manifest): string
    {
        $studly = basename((string) $manifest['path']) ?: Str::studly($manifest['name'] ?? $manifest['slug']);

        return "Modules\\{$studly}\\Database\\Seeders\\DatabaseSeeder";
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

    private function syncMenu(array $manifest, bool $active, string $menuKey = 'menu'): void
    {
        $menu = (array) ($manifest[$menuKey] ?? []);

        if (empty($menu)) {
            return;
        }

        $parent = Module::updateOrCreate(
            ['slug' => $menu['slug'] ?? $manifest['slug']],
            [
                'parent_id' => null,
                'name' => $menu['name'] ?? $manifest['name'],
                'icon' => $menu['icon'] ?? $manifest['icon'],
                'route' => $menu['route'] ?? null,
                'page' => $menu['page'] ?? null,
                'sort_order' => $menu['sort_order'] ?? $manifest['sort_order'],
                'module_for' => $menu['module_for'] ?? 'admin',
                'sidebar_group' => $menu['sidebar_group'] ?? null,
                'is_active' => $active,
                'show_in_sidebar' => $active,
                'submenu_layout' => $menu['submenu_layout'] ?? null,
            ]
        );

        $childSlugs = $this->syncMenuChildren((array) ($menu['children'] ?? []), $parent, $menu, $active);

        $knownSlugs = array_values(array_filter([
            $parent->slug,
            ...$childSlugs,
        ]));

        $rootSlug = (string) $parent->slug;
        $childrenQuery = Module::query()
            ->where(function ($query) use ($parent, $rootSlug): void {
                $query->where('parent_id', $parent->id)
                    ->orWhere('slug', $rootSlug)
                    ->orWhere('slug', 'like', $rootSlug.'-%');
            });

        if ($active && $knownSlugs !== []) {
            $childrenQuery->whereNotIn('slug', $knownSlugs);
        }

        $childrenQuery->update([
            'is_active' => false,
            'show_in_sidebar' => false,
        ]);
    }

    private function syncMenuChildren(array $children, Module $parent, array $rootMenu, bool $active): array
    {
        $slugs = [];
        foreach (array_values($children) as $index => $child) {
            $module = Module::updateOrCreate(['slug' => $child['slug']], [
                'parent_id' => $parent->id,
                'name' => $child['name'],
                'icon' => $child['icon'] ?? 'Circle',
                'route' => array_key_exists('route', $child) ? $child['route'] : (empty($child['children']) ? '/'.Str::slug($child['slug']) : null),
                'page' => $child['page'] ?? null,
                'sort_order' => $child['sort_order'] ?? $index + 1,
                'module_for' => $rootMenu['module_for'] ?? 'admin',
                'sidebar_group' => $rootMenu['sidebar_group'] ?? null,
                'is_active' => $active,
                'show_in_sidebar' => $active && $parent->show_in_sidebar && ($child['show_in_sidebar'] ?? true),
            ]);
            $slugs[] = $module->slug;
            $slugs = [...$slugs, ...$this->syncMenuChildren((array) ($child['children'] ?? []), $module, $rootMenu, $active)];
        }

        return $slugs;
    }

    private function menuDescendantSlugs(array $children): array
    {
        $slugs = [];
        foreach ($children as $child) {
            $slugs[] = $child['slug'];
            $slugs = [...$slugs, ...$this->menuDescendantSlugs((array) ($child['children'] ?? []))];
        }

        return $slugs;
    }

    private function syncPermissions(array $manifest, bool $active): void
    {
        $permissionKeys = [];
        $moduleSlugs = array_values(array_filter([
            $manifest['menu']['slug'] ?? $manifest['slug'],
            ...$this->menuDescendantSlugs((array) ($manifest['menu']['children'] ?? [])),
            $manifest['seller_menu']['slug'] ?? null,
            ...$this->menuDescendantSlugs((array) ($manifest['seller_menu']['children'] ?? [])),
        ]));
        $modulesBySlug = Module::query()
            ->whereIn('slug', $moduleSlugs)
            ->get()
            ->keyBy('slug');

        foreach ($manifest['permissions'] as $permissionData) {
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
            throw new RuntimeException("This module requires app version {$minimumVersion} or newer. Current app version is {$currentVersion}.");
        }
    }

    private function ensureDependenciesInstalled(array $manifest): void
    {
        foreach ($manifest['dependencies'] as $dependency) {
            $dependencySlug = is_array($dependency) ? ($dependency['slug'] ?? null) : $dependency;

            if (! $dependencySlug) {
                continue;
            }

            $installed = $this->packageStatus->isRuntimeAllowed((string) $dependencySlug);

            if (! $installed) {
                $dependencyName = $this->moduleName((string) $dependencySlug);

                throw new RuntimeException("{$manifest['name']} needs {$dependencyName}. Turn on {$dependencyName} first, then try again.");
            }
        }
    }

    /** A module another enabled module runs on stays on: turning it off would break that module's pages. */
    private function ensureNoEnabledDependents(array $manifest): void
    {
        $dependents = InstalledPackage::query()
            ->modules()
            ->enabled()
            ->where('slug', '!=', $manifest['slug'])
            ->get(['name', 'dependencies'])
            ->filter(fn (InstalledPackage $module): bool => collect($module->dependencies)
                ->contains(fn (mixed $dependency): bool => (is_array($dependency) ? ($dependency['slug'] ?? null) : $dependency) === $manifest['slug']))
            ->pluck('name')
            ->join(', ', ' and ');

        if ($dependents !== '') {
            throw new RuntimeException("{$dependents} needs {$manifest['name']}. Turn off {$dependents} first, then try again.");
        }
    }

    private function moduleName(string $slug): string
    {
        return InstalledPackage::query()->where('slug', $slug)->value('name') ?: Str::headline($slug);
    }

    private function installedModule(string $slug): InstalledPackage
    {
        $module = InstalledPackage::query()
            ->modules()
            ->where('slug', $slug)
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->first();

        if (! $module) {
            throw new RuntimeException("Module [{$slug}] is not installed. Run [php artisan module:install {$slug}] first.");
        }

        return $module;
    }
}
