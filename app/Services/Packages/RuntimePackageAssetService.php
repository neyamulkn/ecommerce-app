<?php

namespace App\Services\Packages;

use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeRegistryService;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class RuntimePackageAssetService
{
    public function __construct(
        private readonly ThemeRegistryService $themes,
        private readonly PackageStatusService $packages,
    ) {}

    public function activeAssets(?string $theme = null, ?string $surface = null): array
    {
        $scripts = [];
        $styles = [];
        $modules = [];
        $runtimePackages = $this->packages->runtimePackages();
        $enabledModules = $runtimePackages
            ->where('package_type', 'module')
            ->pluck('slug')
            ->values()
            ->all();

        foreach ($runtimePackages as $package) {
            $directory = $package['package_type'] === 'module' ? 'modules' : 'addons';
            $this->appendManifestAssets(
                public_path('package-builds/'.$directory.'/'.$this->packageSlug($package['slug']).'/manifest.json'),
                $scripts,
                $styles,
                $modules,
                surface: $surface,
            );
        }

        $activeTheme = $theme ?: ActiveTheme::key();

        if (Str::lower($activeTheme) !== ActiveTheme::BASE) {
            $this->appendManifestAssets(
                public_path('package-builds/themes/'.$this->packageSlug($activeTheme).'/manifest.json'),
                $scripts,
                $styles,
                $modules,
                $enabledModules,
                $surface,
            );
        }

        return [
            'scripts' => array_values(array_unique($scripts)),
            'styles' => array_values(array_unique($styles)),
            // Scripts built as ES modules; the loader adds type="module" for these.
            'modules' => array_values(array_unique($modules)),
        ];
    }

    /**
     * Packages that serve the customer portal but not the public site (e.g. Support Tickets). The portal runs inside
     * the public page, which loads only frontend packages, so the portal loads these itself when it opens.
     */
    public function customerPortalOnlyAssets(): array
    {
        $scripts = [];
        $styles = [];
        $modules = [];

        foreach ($this->packages->runtimePackages() as $package) {
            $directory = $package['package_type'] === 'module' ? 'modules' : 'addons';
            $manifestPath = public_path('package-builds/'.$directory.'/'.$this->packageSlug($package['slug']).'/manifest.json');
            $manifest = File::isFile($manifestPath) ? json_decode(File::get($manifestPath), true) : null;

            if (! is_array($manifest) || ! array_key_exists('surfaces', $manifest)
                || $this->manifestSupportsSurface($manifest, 'frontend')
                || ! $this->manifestSupportsSurface($manifest, 'customer-portal')) {
                continue;
            }

            $this->appendManifestAssets($manifestPath, $scripts, $styles, $modules, surface: 'customer-portal');
        }

        return [
            'scripts' => array_values(array_unique($scripts)),
            'styles' => array_values(array_unique($styles)),
            'modules' => array_values(array_unique($modules)),
        ];
    }

    public function publishModule(array $manifest): void
    {
        $this->publish(
            (string) $manifest['path'],
            public_path('package-builds/modules/'.$this->packageSlug((string) $manifest['slug'])),
            'module',
            (string) $manifest['slug'],
            (string) $manifest['version'],
        );
    }

    /**
     * Remove a module's published assets. Safe to call any time: the module's own
     * dist/ folder (the thing this was copied from) is untouched, so a later
     * install/enable just republishes fresh from it — no rebuild required.
     */
    public function unpublishModule(string $slug): void
    {
        $this->removePublished(public_path('package-builds/modules/'.$this->packageSlug($slug)));
    }

    public function publishTheme(string $theme): void
    {
        // 'default' is a virtual theme value with no package on disk — it falls back to
        // the built-in frontend/builder components, so there's nothing to build or publish.
        if (Str::lower(trim($theme)) === 'default') {
            return;
        }

        $themePath = resource_path('js/themes/'.basename($theme));
        $themeManifestPath = $themePath.DIRECTORY_SEPARATOR.'theme.json';
        $themeManifest = File::isFile($themeManifestPath)
            ? json_decode(File::get($themeManifestPath), true)
            : [];

        $this->publish(
            $themePath,
            public_path('package-builds/themes/'.$this->packageSlug($theme)),
            'theme',
            (string) ($themeManifest['key'] ?? $theme),
            (string) ($themeManifest['version'] ?? ''),
        );
    }

    public function publishAddon(array $manifest): void
    {
        $this->publish(
            (string) $manifest['path'],
            public_path('package-builds/addons/'.$this->packageSlug((string) $manifest['slug'])),
            'addon',
            (string) $manifest['slug'],
            (string) $manifest['version'],
        );
    }

    /** @see unpublishModule() */
    public function unpublishAddon(string $slug): void
    {
        $this->removePublished(public_path('package-builds/addons/'.$this->packageSlug($slug)));
    }

    public function unpublishTheme(string $theme): void
    {
        $this->removePublished(public_path('package-builds/themes/'.$this->packageSlug($theme)));
    }

    private function removePublished(string $publicPath): void
    {
        if (File::isDirectory($publicPath)) {
            File::deleteDirectory($publicPath);
        }
    }

    private function publish(
        string $packagePath,
        string $publicPath,
        string $expectedKind,
        string $expectedKey,
        string $expectedVersion,
    ): void {
        $distPath = $packagePath.DIRECTORY_SEPARATOR.'dist';
        $manifestPath = $distPath.DIRECTORY_SEPARATOR.'manifest.json';

        if (! File::isFile($manifestPath)) {
            // Unlike appendManifestAssets() (read on every request, where a missing
            // manifest just means "this optional package has nothing to serve yet"),
            // this method only runs from an explicit install/activate action. Staying
            // silent here would let a module/theme/addon go "enabled" in the database
            // with no JS ever published for it, and nothing would tell the admin why.
            throw new RuntimeException(
                "Runtime package [{$expectedKey}] has no build output. Run the build "
                .'(e.g. `npm run build:packages` or `node resources/js/build-packages/build-runtime-packages.mjs`) '
                .'before installing or activating it.'
            );
        }

        $manifest = json_decode(File::get($manifestPath), true);

        if (
            ! is_array($manifest)
            || Str::lower((string) ($manifest['kind'] ?? '')) !== Str::lower($expectedKind)
            || $this->packageSlug((string) ($manifest['key'] ?? '')) !== $this->packageSlug($expectedKey)
        ) {
            throw new RuntimeException('Runtime package manifest does not match the package being installed.');
        }

        $builtVersion = (string) ($manifest['version'] ?? '');

        if ($expectedKind === 'theme' && $expectedVersion !== '' && $builtVersion !== $expectedVersion) {
            throw new RuntimeException(
                'Runtime assets for ['.$expectedKey.'] were built for version ['.($builtVersion !== '' ? $builtVersion : 'missing')
                .'], but the package version is ['.$expectedVersion.']. Rebuild the package assets and upload a new ZIP.'
            );
        }

        $this->validateManifestAssets($distPath, $manifest);

        $temporaryPath = $publicPath.'.tmp-'.Str::random(8);
        $backupPath = $publicPath.'.backup-'.Str::random(8);
        $hadPublishedAssets = File::isDirectory($publicPath);
        File::ensureDirectoryExists(dirname($publicPath));

        try {
            if (! File::copyDirectory($distPath, $temporaryPath)) {
                throw new RuntimeException('Unable to stage runtime package assets.');
            }

            if ($hadPublishedAssets && ! $this->moveDirectoryWithRetry($publicPath, $backupPath)) {
                throw new RuntimeException('Unable to back up the currently published runtime assets.');
            }

            if (! $this->moveDirectoryWithRetry($temporaryPath, $publicPath)) {
                throw new RuntimeException('Unable to publish runtime package assets.');
            }

            if (File::isDirectory($backupPath)) {
                File::deleteDirectory($backupPath);
            }
        } catch (\Throwable $exception) {
            if (File::isDirectory($backupPath)) {
                if (File::isDirectory($publicPath)) {
                    File::deleteDirectory($publicPath);
                }

                $this->moveDirectoryWithRetry($backupPath, $publicPath);
            }

            throw $exception;
        } finally {
            if (File::isDirectory($temporaryPath)) {
                File::deleteDirectory($temporaryPath);
            }

            if (File::isDirectory($backupPath)) {
                File::deleteDirectory($backupPath);
            }
        }
    }

    /**
     * File::moveDirectory() is a thin wrapper over PHP's rename(), which on Windows
     * can transiently fail with "Access is denied" if antivirus, search indexing, or
     * a web server worker still has a file inside the directory briefly open/locked
     * — even just for reading. A short retry rides out that window instead of failing
     * the whole install/publish action on what is usually a one-off timing collision.
     */
    private function moveDirectoryWithRetry(string $from, string $to, int $attempts = 5, int $delayMs = 200): bool
    {
        for ($attempt = 1; $attempt <= $attempts; $attempt++) {
            if (File::moveDirectory($from, $to)) {
                return true;
            }

            if ($attempt < $attempts) {
                usleep($delayMs * 1000);
            }
        }

        return false;
    }

    private function validateManifestAssets(string $distPath, array $manifest): void
    {
        $assetGroups = [
            (array) ($manifest['assets'] ?? []),
            (array) ($manifest['frontendAssets'] ?? []),
            ...array_values((array) ($manifest['modules'] ?? [])),
        ];

        foreach ($assetGroups as $assets) {
            foreach (['js', 'css'] as $type) {
                $relativePath = str_replace('\\', '/', trim((string) ($assets[$type] ?? '')));

                if ($relativePath === '') {
                    continue;
                }

                if (
                    Str::startsWith($relativePath, ['/'])
                    || preg_match('/^[A-Za-z]:\//', $relativePath) === 1
                    || str_contains($relativePath, '../')
                ) {
                    throw new RuntimeException('Runtime package manifest contains an invalid asset path.');
                }

                if (! File::isFile($distPath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $relativePath))) {
                    throw new RuntimeException("Runtime package asset [{$relativePath}] is missing.");
                }
            }
        }
    }

    private function appendManifestAssets(
        string $manifestPath,
        array &$scripts,
        array &$styles,
        array &$modules,
        ?array $enabledModules = null,
        ?string $surface = null,
    ): void {
        if (! File::isFile($manifestPath)) {
            return;
        }

        $manifest = json_decode(File::get($manifestPath), true);

        if (! is_array($manifest)) {
            return;
        }

        if (! $this->manifestSupportsSurface($manifest, $surface)) {
            return;
        }

        $isModule = Str::lower((string) ($manifest['format'] ?? '')) === 'es';
        $root = str_replace(
            DIRECTORY_SEPARATOR,
            '/',
            Str::after(dirname($manifestPath), public_path()),
        );
        $this->appendAssetGroup(
            $this->availableAssetGroup(dirname($manifestPath), $this->assetsForSurface($manifest, $surface)),
            $root,
            $scripts,
            $styles,
            $modules,
            $isModule,
        );

        $enabled = collect($enabledModules ?? [])->map(
            fn ($module) => $this->packageSlug((string) $module),
        );

        foreach ((array) ($manifest['modules'] ?? []) as $module => $assets) {
            if (
                $enabledModules !== null
                && ! $enabled->contains($this->packageSlug((string) $module))
            ) {
                continue;
            }

            $this->appendAssetGroup(
                $this->availableAssetGroup(dirname($manifestPath), (array) $assets),
                $root,
                $scripts,
                $styles,
                $modules,
                $isModule,
            );
        }
    }

    /**
     * Public pages get the frontend-only bundle when the package ships one (a fraction of the full bundle,
     * which also holds the admin and page-builder code). Everything else, and packages built before
     * `frontendAssets` existed, use the full bundle.
     *
     * @return array<string, mixed>
     */
    private function assetsForSurface(array $manifest, ?string $surface): array
    {
        $frontend = (array) ($manifest['frontendAssets'] ?? []);

        if (in_array(Str::lower(trim((string) $surface)), ['frontend', 'preview'], true) && ! empty($frontend['js'])) {
            return $frontend;
        }

        return (array) ($manifest['assets'] ?? []);
    }

    private function availableAssetGroup(string $manifestDirectory, array $assets): array
    {
        return collect(['js', 'css'])
            ->mapWithKeys(function (string $type) use ($assets, $manifestDirectory): array {
                $relativePath = str_replace('\\', '/', trim((string) ($assets[$type] ?? '')));

                if (
                    $relativePath === ''
                    || Str::startsWith($relativePath, ['/'])
                    || preg_match('/^[A-Za-z]:\//', $relativePath) === 1
                    || in_array('..', explode('/', $relativePath), true)
                    || ! File::isFile(
                        $manifestDirectory
                        .DIRECTORY_SEPARATOR
                        .str_replace('/', DIRECTORY_SEPARATOR, $relativePath),
                    )
                ) {
                    return [];
                }

                return [$type => $relativePath];
            })
            ->all();
    }

    /** A package built as an ES module also lists its script in $modules, so the loader adds type="module". */
    private function appendAssetGroup(
        array $assets,
        string $root,
        array &$scripts,
        array &$styles,
        array &$modules,
        bool $isModule,
    ): void {
        if (! empty($assets['js'])) {
            $scripts[] = asset(trim($root.'/'.ltrim((string) $assets['js'], '/'), '/'));

            if ($isModule) {
                $modules[] = end($scripts);
            }
        }

        if (! empty($assets['css'])) {
            $styles[] = asset(trim($root.'/'.ltrim((string) $assets['css'], '/'), '/'));
        }
    }

    private function manifestSupportsSurface(array $manifest, ?string $surface): bool
    {
        if ($surface === null || ! array_key_exists('surfaces', $manifest)) {
            return true;
        }

        $normalizedSurface = Str::lower(trim($surface));
        $packageKind = Str::lower(trim((string) ($manifest['kind'] ?? '')));

        if ($normalizedSurface === 'preview') {
            $normalizedSurface = 'frontend';
        }

        $supportedSurfaces = collect((array) $manifest['surfaces'])
            ->map(fn ($value): string => Str::lower(trim((string) $value)))
            ->filter();

        // Customer-facing portal pages share the active storefront theme shell.
        // A theme built for the frontend is therefore valid for this surface too,
        // while module/addon assets remain restricted to their declared surfaces.
        if ($normalizedSurface === 'customer-portal' && $packageKind === 'theme') {
            return $supportedSurfaces->contains('frontend');
        }

        return $supportedSurfaces->contains($normalizedSurface);
    }

    private function packageSlug(string $value): string
    {
        return Str::slug(Str::snake(trim($value), ' '));
    }
}
