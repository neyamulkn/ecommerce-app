<?php

namespace App\Support\Runtime;

use App\Models\InstalledPackage;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Packages\PackageDiscoveryService;
use App\Services\Packages\PackageLifecycleService;
use App\Services\Packages\RuntimePackageAssetService;
use App\Services\Theme\ActiveTheme;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;
use ZipArchive;

class RuntimePackageInstaller
{
    public function __construct(
        private readonly RuntimeState $state,
        private readonly PackageLifecycleService $packages,
        private readonly RuntimeEndpointGuard $endpoints,
        private readonly RuntimePackageCatalog $catalog,
        private readonly PackageDiscoveryService $discovery,
        private readonly RuntimePackageAssetService $runtimeAssets,
    ) {}

    public function reinstall(string $type, string $slug, string $domain): InstalledPackage
    {
        if (! in_array($type, RuntimePackageType::TYPES, true)) {
            throw new RuntimeException('Unsupported package type.');
        }

        $slug = Str::slug($slug);

        if ($this->bypassesLicense($type, $slug)) {
            return $type === InstalledPackage::TYPE_THEME
                ? $this->recordTheme($this->localThemeManifest($slug))
                : $this->packages->install($slug);
        }

        $catalog = $this->catalog->get($domain, true);
        $entitlement = collect($catalog[RuntimePackageType::collection($type)])->firstWhere('slug', $slug);

        if (! $entitlement || ! ($entitlement['entitled'] ?? false) || ($entitlement['expired'] ?? false)) {
            throw new RuntimeException('This package is not active on your license. Refresh or renew your license before reinstalling.');
        }

        $expiresAt = $entitlement['expires_at'] ?? null;
        try {
            $expired = $expiresAt !== null && ! Carbon::parse($expiresAt)->isFuture();
        } catch (Throwable $exception) {
            throw new RuntimeException('The package license expiry could not be verified.', 0, $exception);
        }
        if ($expired) {
            throw new RuntimeException('This package license has expired. Renew it before reinstalling.');
        }

        if (! app()->environment('local') || ! $this->hasLocalPackage($type, $slug)) {
            return $this->install($type, $slug, $domain, expiresAt: $expiresAt, preferLocalFiles: false);
        }

        // Reuse installation and publish local dist assets without downloading a ZIP.
        $package = $type === InstalledPackage::TYPE_THEME
            ? $this->recordTheme($this->localThemeManifest($slug))
            : $this->packages->install($slug, 'authority');
        $package->forceFill([
            'entitlement_status' => InstalledPackage::ENTITLEMENT_ACTIVE,
            'entitled_until' => $expiresAt,
            'entitlement_last_verified_at' => now(),
        ])->save();

        return $package;
    }

    public function install(
        string $type,
        string $slug,
        string $domain,
        ?string $version = null,
        ?string $expiresAt = null,
        bool $preferLocalFiles = true,
    ): InstalledPackage {
        if (! in_array($type, RuntimePackageType::TYPES, true)) {
            throw new RuntimeException('Unsupported package type.');
        }

        if ($preferLocalFiles && app()->environment('local') && $this->hasLocalPackage($type, $slug)) {
            return $this->reinstall($type, $slug, $domain);
        }

        if (! class_exists(ZipArchive::class)) {
            throw new RuntimeException('PHP ZipArchive extension is required for package installation.');
        }

        $state = $this->state->read();
        $workingDirectory = storage_path('app/.runtime/packages');
        $zipPath = $workingDirectory.'/'.uniqid($type.'_', true).'.zip';
        $extractPath = $workingDirectory.'/'.uniqid('extract_', true);
        $backupPath = $workingDirectory.'/'.uniqid('backup_', true);
        $keepBackup = false;
        File::ensureDirectoryExists($workingDirectory);

        try {
            $packageUrl = $this->packageUrl($type, $slug);
            $this->endpoints->ensureAllowed($packageUrl, 'central package URL');

            $response = Http::asJson()
                ->accept('application/zip')
                ->connectTimeout(max(1, (int) config('runtime.heartbeat_connect_timeout', 3)))
                ->timeout(120)
                ->withOptions(['sink' => $zipPath])
                ->post($packageUrl, array_filter([
                    'installation_id' => (string) ($state['installation_id'] ?? ''),
                    'domain' => $domain,
                    'app_version' => (string) config('runtime.release', '1.0.0'),
                    'php_version' => PHP_VERSION,
                    'certificate' => (string) ($state['certificate'] ?? ''),
                    'signature' => (string) ($state['signature'] ?? ''),
                    'version' => $version,
                ], fn (mixed $value): bool => $value !== null && $value !== ''));

            if (! $response->successful() || ! File::exists($zipPath)) {
                throw new RuntimeException('The central portal refused or could not provide this package.');
            }

            $expectedHash = strtolower(trim($response->header('X-Package-SHA256')));
            $actualHash = hash_file('sha256', $zipPath);

            if ($expectedHash === '' || ! is_string($actualHash) || ! hash_equals($expectedHash, strtolower($actualHash))) {
                throw new RuntimeException('The downloaded package failed its integrity check.');
            }

            $manifest = $this->extract($zipPath, $extractPath, $type, $slug, $version);
            $targetPath = $this->targetPath($type, $manifest);
            $hadExisting = File::isDirectory($targetPath);

            if ($hadExisting && ! File::copyDirectory($targetPath, $backupPath)) {
                throw new RuntimeException('The existing package could not be backed up.');
            }

            try {
                if ($hadExisting && ! File::deleteDirectory($targetPath)) {
                    throw new RuntimeException('The existing package could not be replaced.');
                }

                if (! File::copyDirectory($manifest['path'], $targetPath)) {
                    throw new RuntimeException('The package could not be copied into the application.');
                }

                // Read the new files (menus, providers, migrations) below, not the replaced ones still in opcache.
                $this->forgetCompiledPhp($targetPath);

                $installed = $type === InstalledPackage::TYPE_THEME
                    ? $this->installTheme($manifest)
                    : $this->packages->install($manifest['slug'], 'authority');
                $installed->forceFill([
                    'entitlement_status' => InstalledPackage::ENTITLEMENT_ACTIVE,
                    'entitled_until' => $expiresAt,
                    'entitlement_last_verified_at' => now(),
                ])->save();
            } catch (Throwable $exception) {
                if (File::isDirectory($targetPath) && ! File::deleteDirectory($targetPath)) {
                    $keepBackup = $hadExisting;

                    throw new RuntimeException('The package update failed and its files could not be restored. The previous files remain at '.$backupPath, 0, $exception);
                }

                if ($hadExisting && ! File::copyDirectory($backupPath, $targetPath)) {
                    $keepBackup = true;

                    throw new RuntimeException('The package update failed and its files could not be restored. The previous files remain at '.$backupPath, 0, $exception);
                }

                throw $exception;
            }

            return $installed;
        } finally {
            File::delete($zipPath);
            $this->deleteDirectory($extractPath);
            if (! $keepBackup) {
                $this->deleteDirectory($backupPath);
            }
        }
    }

    /**
     * Production PHP-FPM often runs opcache with validate_timestamps off, so replaced PHP files keep serving
     * their old compiled code (old menus, old controllers) until PHP restarts. Drop each one straight away;
     * unlike opcache_reset() this also applies to the rest of the current request.
     */
    private function forgetCompiledPhp(string $path): void
    {
        if (! function_exists('opcache_invalidate') || ! File::isDirectory($path)) {
            return;
        }

        foreach (File::allFiles($path) as $file) {
            if ($file->getExtension() === 'php') {
                @opcache_invalidate($file->getPathname(), true);
            }
        }
    }

    /**
     * Development bypass: local package files are installed without a license/catalog check.
     */
    public function bypassesLicense(string $type, string $slug): bool
    {
        return PackageLifecycleService::skipsLicenseCheck() && $this->hasLocalPackage($type, Str::slug($slug));
    }

    private function hasLocalPackage(string $type, string $slug): bool
    {
        if ($type === InstalledPackage::TYPE_THEME) {
            return $this->findLocalTheme($slug) !== null;
        }

        try {
            $manifest = $this->discovery->manifest($slug);
        } catch (RuntimeException|\JsonException) {
            return false;
        }

        if ($manifest['package_type'] !== $type || $manifest['slug'] !== Str::slug($slug)) {
            return false;
        }

        $provider = (string) ($manifest['provider'] ?? '');
        $root = $type === InstalledPackage::TYPE_MODULE ? 'Modules' : 'Addons';
        $segments = explode('\\', $provider);

        if ($provider !== '') {
            if (($segments[0] ?? null) !== $root || count($segments) < 3) {
                return false;
            }

            foreach ($segments as $segment) {
                if (preg_match('/^[A-Za-z][A-Za-z0-9_]*$/D', $segment) !== 1) {
                    return false;
                }
            }

            if (! File::isFile($manifest['path'].'/'.implode('/', array_slice($segments, 2)).'.php')) {
                return false;
            }
        }

        return File::isDirectory($manifest['path']);
    }

    /**
     * Where a downloaded theme goes. A theme that ships with the application (no store record) or a theme whose
     * source is checked out locally is never overwritten by a store package.
     *
     * @param  array{slug: string, key: string}  $manifest
     */
    private function replaceableThemePath(array $manifest): string
    {
        $path = $this->themePath($manifest['key']);

        if (! File::isDirectory($path)) {
            return $path;
        }

        $fromStore = InstalledPackage::query()->themes()->where('slug', $manifest['slug'])->where('source', 'authority')->exists();

        if (! $fromStore) {
            throw new RuntimeException('A theme with this key already ships with the application and cannot be replaced from the store.');
        }

        if (app()->environment('local') && (File::isDirectory($path.'/layouts') || File::isDirectory($path.'/widgets'))) {
            throw new RuntimeException('This theme has its source checked out in local development; it is not replaced from the store.');
        }

        return $path;
    }

    /** Records the theme and, when it is the one in use, publishes its new build right away. */
    private function installTheme(array $manifest): InstalledPackage
    {
        $package = $this->recordTheme($manifest);

        if (Str::slug(ActiveTheme::key()) === $manifest['slug']) {
            $this->runtimeAssets->publishTheme($manifest['key']);
        }

        BuilderBlockRegistryService::clearCache();

        return $package;
    }

    private function themePath(string $key): string
    {
        return resource_path('js/themes/'.$key);
    }

    /** @return array{slug: string, key: string, path: string}|null */
    private function findLocalTheme(string $slug): ?array
    {
        foreach (File::directories(resource_path('js/themes')) as $directory) {
            if (Str::slug(basename($directory)) === Str::slug($slug) && File::isFile($directory.'/theme.json')) {
                return ['slug' => Str::slug($slug), 'key' => basename($directory), 'path' => $directory];
            }
        }

        return null;
    }

    /** @return array{slug: string, key: string, path: string} */
    private function localThemeManifest(string $slug): array
    {
        return $this->findLocalTheme($slug) ?? throw new RuntimeException('The theme files are not available on this installation.');
    }

    /**
     * Themes have no migrations or providers; installing one only records it (and its license) so the
     * registry can tell a licensed theme from a bundled one.
     *
     * @param  array{slug: string, key: string, path: string}  $manifest
     */
    private function recordTheme(array $manifest): InstalledPackage
    {
        $theme = json_decode(File::get($manifest['path'].'/theme.json'), true, 512, JSON_THROW_ON_ERROR);
        $package = InstalledPackage::query()->firstOrNew([
            'package_type' => InstalledPackage::TYPE_THEME,
            'slug' => $manifest['slug'],
        ]);

        $package->fill([
            'name' => (string) ($theme['name'] ?? $manifest['key']),
            'version' => (string) ($theme['version'] ?? '1.0.0'),
            'status' => InstalledPackage::STATUS_ENABLED,
            'source' => 'authority',
            'installed_at' => $package->installed_at ?? now(),
            'enabled_at' => now(),
            'disabled_at' => null,
            'uninstalled_at' => null,
            'last_updated_at' => now(),
        ])->save();

        return $package;
    }

    private function packageUrl(string $type, string $slug): string
    {
        $catalogUrl = (string) config('runtime.catalog_url');
        $base = preg_replace('#/catalog/modules/?$#', '/packages/'.RuntimePackageType::collection($type), $catalogUrl);

        if (! is_string($base) || $base === $catalogUrl) {
            throw new RuntimeException('The central package URL is not configured.');
        }

        return rtrim($base, '/').'/'.rawurlencode($slug);
    }

    /**
     * @return array{slug: string, key: string, path: string, provider: string, scope: string, module_slug: string|null}
     */
    private function extract(
        string $zipPath,
        string $extractPath,
        string $type,
        string $expectedSlug,
        ?string $version,
    ): array {
        File::ensureDirectoryExists($extractPath);
        $zip = new ZipArchive;

        if ($zip->open($zipPath) !== true) {
            throw new RuntimeException('The downloaded package ZIP could not be opened.');
        }

        try {
            for ($index = 0; $index < $zip->numFiles; $index++) {
                $entry = str_replace('\\', '/', (string) $zip->getNameIndex($index));

                if ($entry === '' || Str::startsWith($entry, ['/', '../']) || str_contains($entry, '../') || preg_match('/^[A-Za-z]:\//', $entry)) {
                    throw new RuntimeException('The package ZIP contains an unsafe path.');
                }
            }

            if (! $zip->extractTo($extractPath)) {
                throw new RuntimeException('The package ZIP could not be extracted.');
            }
        } finally {
            $zip->close();
        }

        $manifestName = RuntimePackageType::manifestName($type);
        $manifestFile = collect(File::allFiles($extractPath))
            ->first(function ($file) use ($manifestName, $expectedSlug): bool {
                if ($file->getFilename() !== $manifestName) {
                    return false;
                }

                $manifest = json_decode(File::get($file->getPathname()), true);

                return Str::slug((string) ($manifest['slug'] ?? $manifest['key'] ?? '')) === Str::slug($expectedSlug);
            });

        if ($manifestFile === null) {
            throw new RuntimeException("The package ZIP is missing a matching {$manifestName} file.");
        }

        $manifest = json_decode(File::get($manifestFile->getPathname()), true, 512, JSON_THROW_ON_ERROR);

        if ($version !== null && version_compare(ltrim((string) ($manifest['version'] ?? ''), 'vV'), ltrim($version, 'vV')) !== 0) {
            throw new RuntimeException('The package ZIP version does not match the requested version.');
        }

        $slug = (string) ($manifest['slug'] ?? $manifest['key']);

        return [
            'slug' => Str::slug($slug),
            'key' => (string) ($manifest['key'] ?? $slug),
            'path' => $manifestFile->getPath(),
            'provider' => (string) ($manifest['provider'] ?? ''),
            'scope' => strtolower((string) ($manifest['scope'] ?? $manifest['addon_scope'] ?? 'global')),
            'module_slug' => filled($manifest['module'] ?? $manifest['module_slug'] ?? null)
                ? Str::slug((string) ($manifest['module'] ?? $manifest['module_slug']))
                : null,
        ];
    }

    private function targetPath(string $type, array $manifest): string
    {
        if ($type === InstalledPackage::TYPE_THEME) {
            if (preg_match('/^[A-Za-z][A-Za-z0-9_-]*$/D', $manifest['key']) !== 1
                || Str::slug($manifest['key']) !== $manifest['slug']) {
                throw new RuntimeException('The theme key does not match its slug.');
            }

            if (! File::isFile($manifest['path'].'/dist/manifest.json')) {
                throw new RuntimeException('The theme package does not contain its built dist/manifest.json.');
            }

            return $this->replaceableThemePath($manifest);
        }

        $root = $type === InstalledPackage::TYPE_MODULE ? 'Modules' : 'Addons';
        $provider = $manifest['provider'];
        $directory = Str::studly($manifest['slug']);

        if ($provider !== '') {
            $segments = explode('\\', $provider);

            if (($segments[0] ?? null) !== $root
                || count($segments) < 3
                || preg_match('/^[A-Za-z][A-Za-z0-9_]*$/D', $segments[1]) !== 1) {
                throw new RuntimeException('The package provider namespace is invalid.');
            }

            $directory = $segments[1];
        }

        $acceptedSlugs = [$manifest['slug']];

        if ($type === InstalledPackage::TYPE_ADDON && $manifest['module_slug'] !== null) {
            $prefix = $manifest['module_slug'].'-';

            if (Str::startsWith($manifest['slug'], $prefix)) {
                $acceptedSlugs[] = Str::after($manifest['slug'], $prefix);
            }
        }

        $normalizedDirectory = strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', $directory));
        $normalizedSlugs = array_map(
            fn (string $slug): string => strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', $slug)),
            $acceptedSlugs,
        );

        if (! in_array($normalizedDirectory, $normalizedSlugs, true)) {
            throw new RuntimeException('The package provider namespace does not match its slug.');
        }

        return base_path($root.'/'.$directory);
    }

    private function deleteDirectory(string $path): void
    {
        if (File::isDirectory($path)) {
            File::deleteDirectory($path);
        }
    }
}
