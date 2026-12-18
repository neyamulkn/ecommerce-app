<?php

namespace App\Services\Addons;

use App\Models\InstalledPackage;
use App\Services\Packages\PackageStatusService;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use RuntimeException;

class AddonDiscoveryService
{
    private ?array $addonPathsBySlug = null;

    public function availableAddons(): array
    {
        $installed = $this->installedAddonsBySlug();

        return collect($this->addonPaths())
            ->map(fn (string $path) => $this->manifestFromPath($path))
            ->filter()
            ->map(function (array $manifest) use ($installed) {
                $record = $installed[$manifest['slug']] ?? null;

                return [
                    ...$manifest,
                    'installed' => $record !== null && $record->status !== InstalledPackage::STATUS_UNINSTALLED,
                    'status' => $record?->status ?? 'available',
                    'source_type' => $record?->source ?? $manifest['source_type'],
                    'installed_version' => $record?->version,
                    'installed_at' => $record?->installed_at?->toIso8601String(),
                    'last_updated_at' => $record?->last_updated_at?->toIso8601String(),
                    'enabled_at' => $record?->enabled_at?->toIso8601String(),
                    'disabled_at' => $record?->disabled_at?->toIso8601String(),
                ];
            })
            ->sortBy('name')
            ->values()
            ->all();
    }

    public function manifest(string $slug): array
    {
        $slug = $this->normalizeSlug($slug);

        // A package may have been downloaded after this request first scanned Addons.
        if ($this->addonPathsBySlug !== null && ! isset($this->addonPathsBySlug[$slug])) {
            $this->addonPathsBySlug = null;
        }

        if (isset($this->addonPathsBySlug()[$slug])) {
            return $this->manifestFromPath($this->addonPathsBySlug()[$slug]);
        }

        throw new RuntimeException('Addon manifest not found.');
    }

    /** Whether the add-on's files (its addon.json) are on this site. */
    public function has(string $slug): bool
    {
        return isset($this->addonPathsBySlug()[$this->normalizeSlug($slug)]);
    }

    public function addonPath(string $slug): string
    {
        $slug = $this->normalizeSlug($slug);

        if (isset($this->addonPathsBySlug()[$slug])) {
            return $this->addonPathsBySlug()[$slug];
        }

        return $this->manifest($slug)['path'];
    }

    public function addonPaths(): array
    {
        $paths = [];

        if (File::isDirectory(base_path('Addons'))) {
            $paths = array_merge($paths, File::directories(base_path('Addons')));
        }

        return $paths;
    }

    public function enabledAddonKeys(): array
    {
        return app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_ADDON);
    }

    private function normalizeSlug(string $slug): string
    {
        $slug = trim($slug);

        if (preg_match('/^[A-Z0-9]+$/', $slug) === 1 && strlen($slug) > 1) {
            return strtolower($slug);
        }

        return Str::slug(Str::snake($slug, ' '));
    }

    private function addonPathsBySlug(): array
    {
        if ($this->addonPathsBySlug !== null) {
            return $this->addonPathsBySlug;
        }

        $paths = [];

        foreach ($this->addonPaths() as $path) {
            $manifestPath = $path.DIRECTORY_SEPARATOR.'addon.json';

            if (! File::isFile($manifestPath)) {
                continue;
            }

            $manifest = json_decode(File::get($manifestPath), true, 512, JSON_THROW_ON_ERROR);
            $slug = $this->normalizeSlug((string) ($manifest['slug'] ?? basename($path)));

            if ($slug !== '') {
                $paths[$slug] = $path;
            }
        }

        return $this->addonPathsBySlug = $paths;
    }

    private function manifestFromPath(string $path): ?array
    {
        $manifestPath = $path.DIRECTORY_SEPARATOR.'addon.json';

        if (! File::isFile($manifestPath)) {
            return null;
        }

        $manifest = json_decode(File::get($manifestPath), true, 512, JSON_THROW_ON_ERROR);
        $slug = Str::slug((string) ($manifest['slug'] ?? basename($path)));

        if ($slug === '') {
            return null;
        }

        $scope = strtolower((string) ($manifest['scope'] ?? $manifest['addon_scope'] ?? 'global'));
        $moduleSlug = $manifest['module'] ?? $manifest['module_slug'] ?? $manifest['parent_module_slug'] ?? null;
        $pricing = (array) ($manifest['pricing'] ?? []);
        $priceType = $manifest['price_type'] ?? $pricing['type'] ?? 'free';
        $menu = $this->addonConfig($path, 'menus', (array) ($manifest['menu'] ?? []));
        $permissions = $this->mergePermissions(
            $this->permissionsFromMenu($menu),
            $this->addonConfig($path, 'permissions', (array) ($manifest['permissions'] ?? []))
        );

        return [
            'slug' => $slug,
            'name' => (string) ($manifest['name'] ?? Str::headline($slug)),
            'version' => (string) ($manifest['version'] ?? '1.0.0'),
            'provider' => $manifest['provider'] ?? null,
            'source_type' => (string) ($manifest['source_type'] ?? 'local'),
            'price_type' => in_array($priceType, ['free', 'paid'], true)
                ? $priceType
                : 'free',
            'price' => $manifest['price'] ?? $pricing['amount'] ?? null,
            'currency' => $manifest['currency'] ?? $pricing['currency'] ?? null,
            'purchase_url' => $manifest['purchase_url'] ?? null,
            'download_url' => $manifest['download_url'] ?? null,
            'type' => $manifest['type'] ?? null,
            'scope' => in_array($scope, ['global', 'module'], true) ? $scope : 'global',
            'module_slug' => $moduleSlug ? Str::slug((string) $moduleSlug) : null,
            'minimum_app_version' => $manifest['minimum_app_version'] ?? null,
            'sort_order' => (int) ($manifest['sort_order'] ?? 100),
            // Admin path where this addon is configured, e.g. a tab of its module's settings.
            'settings_page' => $manifest['settings_page'] ?? null,
            // Backend page shown in a drawer from Modules & Add-ons instead of opening a page.
            'settings_drawer' => $manifest['settings_drawer'] ?? null,
            'dependencies' => (array) ($manifest['dependencies'] ?? []),
            'menu' => $menu,
            'permissions' => array_values($permissions),
            'path' => $path,
            'metadata' => $manifest,
        ];
    }

    private function addonConfig(string $path, string $name, array $fallback): array
    {
        $configPath = $path.DIRECTORY_SEPARATOR.'Config'.DIRECTORY_SEPARATOR.$name.'.php';

        if (! File::isFile($configPath)) {
            return $fallback;
        }

        $config = require $configPath;

        if (! is_array($config)) {
            throw new RuntimeException("Addon config [Config/{$name}.php] must return an array.");
        }

        return $config;
    }

    private function permissionsFromMenu(array $menu): array
    {
        $permissions = [];

        if (! empty($menu['slug']) && ! empty($menu['name']) && ! empty($menu['route'])) {
            $permissions[] = [
                'permission_key' => $menu['slug'],
                'name' => $menu['view_permission_name'] ?? 'View '.$menu['name'],
                'action' => 'view',
                'module_slug' => $menu['slug'],
            ];

            foreach ((array) ($menu['permissions'] ?? []) as $permission) {
                if (! is_array($permission) || count($permission) < 3) {
                    continue;
                }

                $permissions[] = [
                    'permission_key' => $permission[0],
                    'name' => $permission[1],
                    'action' => $permission[2],
                    'module_slug' => $menu['slug'],
                ];
            }
        }

        foreach ((array) ($menu['children'] ?? []) as $child) {
            if (empty($child['slug']) || empty($child['name'])) {
                continue;
            }

            $permissions[] = [
                'permission_key' => $child['slug'],
                'name' => 'View '.$child['name'],
                'action' => 'view',
                'module_slug' => $child['slug'],
            ];

            foreach ((array) ($child['permissions'] ?? []) as $permission) {
                if (! is_array($permission) || count($permission) < 3) {
                    continue;
                }

                $permissions[] = [
                    'permission_key' => $permission[0],
                    'name' => $permission[1],
                    'action' => $permission[2],
                    'module_slug' => $child['slug'],
                ];
            }
        }

        return $permissions;
    }

    private function mergePermissions(array ...$permissionGroups): array
    {
        $permissions = [];

        foreach ($permissionGroups as $permissionGroup) {
            foreach ($permissionGroup as $permission) {
                $permissionKey = $permission['permission_key'] ?? null;

                if (! $permissionKey) {
                    continue;
                }

                $permissions[$permissionKey] = $permission;
            }
        }

        return $permissions;
    }

    private function installedAddonsBySlug(): array
    {
        if (! Schema::hasTable('installed_packages')) {
            return [];
        }

        return InstalledPackage::query()
            ->addons()
            ->get()
            ->keyBy('slug')
            ->all();
    }
}
