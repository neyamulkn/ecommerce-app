<?php

namespace App\Services\Modules;

use App\Models\InstalledPackage;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use RuntimeException;

class ModuleDiscoveryService
{
    private ?array $modulePathsBySlug = null;

    public function availableModules(): array
    {
        if (! File::isDirectory($this->modulesPath())) {
            return [];
        }

        $installed = $this->installedModulesBySlug();

        return collect(File::directories($this->modulesPath()))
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
                    'settings' => $record?->settings ?? $manifest['settings'],
                    'settings_defaults' => $manifest['settings'],
                    'has_settings' => ! empty($manifest['settings']),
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
        $modulePath = $this->modulePath($slug);
        $manifest = $this->manifestFromPath($modulePath);

        if (! $manifest) {
            throw new RuntimeException('Module manifest not found.');
        }

        return $manifest;
    }

    /**
     * Modules the platform cannot run without (module.json "required": true). They are always installed and
     * enabled, cannot be disabled or uninstalled, and are hidden from the package manager.
     *
     * @return list<string>
     */
    public function requiredSlugs(): array
    {
        return collect($this->availableModules())
            ->filter(fn (array $module): bool => $module['required'])
            ->pluck('slug')
            ->values()
            ->all();
    }

    /** Whether the module's files (its module.json) are on this site. */
    public function has(string $slug): bool
    {
        return File::isFile($this->modulePath($slug).DIRECTORY_SEPARATOR.'module.json');
    }

    public function modulePath(string $slug): string
    {
        $slug = $this->normalizeSlug($slug);

        // Discover newly copied packages using their manifest slug, including acronyms.
        if ($this->modulePathsBySlug !== null && ! isset($this->modulePathsBySlug[$slug])) {
            $this->modulePathsBySlug = null;
        }

        if (isset($this->modulePathsBySlug()[$slug])) {
            return $this->modulePathsBySlug()[$slug];
        }

        return $this->modulesPath(Str::studly($slug));
    }

    public function modulesPath(?string $path = null): string
    {
        return base_path(trim('Modules/'.ltrim((string) $path, '/'), '/'));
    }

    private function manifestFromPath(string $path): ?array
    {
        $manifestPath = $path.DIRECTORY_SEPARATOR.'module.json';

        if (! File::isFile($manifestPath)) {
            return null;
        }

        $manifest = json_decode(File::get($manifestPath), true, 512, JSON_THROW_ON_ERROR);
        $slug = Str::slug((string) ($manifest['slug'] ?? basename($path)));

        if ($slug === '') {
            return null;
        }

        $config = $this->moduleConfig($path, 'config', []);
        $menu = $this->moduleConfig($path, 'menus', (array) ($manifest['menu'] ?? []));
        $sellerMenu = $this->moduleConfig($path, 'seller_menus', (array) ($manifest['seller_menu'] ?? []));
        $notificationTemplates = $this->moduleConfig($path, 'notification_templates', (array) ($manifest['notification_templates'] ?? []));
        $permissions = $this->mergePermissions(
            $this->permissionsFromMenu($menu),
            $this->permissionsFromMenu($sellerMenu, true),
            $this->moduleConfig($path, 'permissions', (array) ($manifest['permissions'] ?? []))
        );
        $settings = $this->moduleConfig($path, 'settings', (array) ($manifest['settings'] ?? []));
        $queueFeatures = $this->moduleConfig($path, 'queue', (array) ($manifest['queue_features'] ?? []));
        $pricing = (array) ($manifest['pricing'] ?? []);
        $priceType = $manifest['price_type'] ?? $pricing['type'] ?? 'free';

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
            'minimum_app_version' => $manifest['minimum_app_version'] ?? null,
            'dependencies' => array_values((array) ($manifest['dependencies'] ?? [])),
            'required' => (bool) ($manifest['required'] ?? false),
            'menu' => $menu,
            'seller_menu' => $sellerMenu,
            'permissions' => array_values($permissions),
            'notification_templates' => array_values($notificationTemplates),
            'settings' => $settings,
            'queue_features' => array_values($queueFeatures),
            'settings_ui' => (string) ($manifest['settings_ui'] ?? $config['settings_ui'] ?? 'modal'),
            'settings_page' => $manifest['settings_page'] ?? $config['settings_page'] ?? null,
            'sort_order' => (int) ($manifest['sort_order'] ?? 100),
            'icon' => $manifest['icon'] ?? 'Box',
            'path' => $path,
            'metadata' => [
                ...$manifest,
                'config' => $config,
                'menu' => $menu,
                'seller_menu' => $sellerMenu,
                'permissions' => array_values($permissions),
                'settings' => $settings,
                'queue_features' => array_values($queueFeatures),
                'notification_templates' => array_values($notificationTemplates),
                'settings_ui' => (string) ($manifest['settings_ui'] ?? $config['settings_ui'] ?? 'modal'),
                'settings_page' => $manifest['settings_page'] ?? $config['settings_page'] ?? null,
            ],
        ];
    }

    private function moduleConfig(string $path, string $name, array $fallback): array
    {
        $configPath = $path.DIRECTORY_SEPARATOR.'Config'.DIRECTORY_SEPARATOR.$name.'.php';

        if (! File::isFile($configPath)) {
            return $fallback;
        }

        // An updated package replaces this file; without this, opcache (validate_timestamps off) keeps the old menu.
        if (function_exists('opcache_invalidate')) {
            @opcache_invalidate($configPath, true);
        }

        $config = require $configPath;

        if (! is_array($config)) {
            throw new RuntimeException("Module config [Config/{$name}.php] must return an array.");
        }

        return $config;
    }

    private function permissionsFromMenu(array $menu, bool $includeRoot = false): array
    {
        $permissions = [];

        if ($includeRoot && ! empty($menu['slug']) && ! empty($menu['name']) && ! empty($menu['route'])) {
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

            if ($child['register_view_permission'] ?? true) {
                $permissions[] = [
                    'permission_key' => $child['slug'],
                    'name' => $child['view_permission_name'] ?? 'View '.$child['name'],
                    'action' => 'view',
                    'module_slug' => $child['slug'],
                ];
            }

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
            $permissions = [...$permissions, ...$this->permissionsFromMenu($child)];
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

        return array_values($permissions);
    }

    private function installedModulesBySlug(): array
    {
        if (! Schema::hasTable('installed_packages')) {
            return [];
        }

        return InstalledPackage::query()
            ->modules()
            ->get()
            ->keyBy('slug')
            ->all();
    }

    private function modulePathsBySlug(): array
    {
        if ($this->modulePathsBySlug !== null) {
            return $this->modulePathsBySlug;
        }

        $paths = [];

        if (! File::isDirectory($this->modulesPath())) {
            return $this->modulePathsBySlug = [];
        }

        foreach (File::directories($this->modulesPath()) as $path) {
            $manifestPath = $path.DIRECTORY_SEPARATOR.'module.json';

            if (! File::isFile($manifestPath)) {
                continue;
            }

            $manifest = json_decode(File::get($manifestPath), true, 512, JSON_THROW_ON_ERROR);
            $slug = $this->normalizeSlug((string) ($manifest['slug'] ?? basename($path)));

            if ($slug !== '') {
                $paths[$slug] = $path;
            }
        }

        return $this->modulePathsBySlug = $paths;
    }

    private function normalizeSlug(string $slug): string
    {
        $slug = trim($slug);

        if (preg_match('/^[A-Z0-9]+$/', $slug) === 1 && strlen($slug) > 1) {
            return strtolower($slug);
        }

        return Str::slug(Str::snake($slug, ' '));
    }
}
