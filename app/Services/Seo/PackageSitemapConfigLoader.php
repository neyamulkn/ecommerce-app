<?php

namespace App\Services\Seo;

use App\Models\InstalledPackage;
use App\Services\Modules\ModuleDiscoveryService;
use App\Services\Packages\PackageStatusService;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Throwable;

class PackageSitemapConfigLoader
{
    private ?array $configs = null;

    private ?array $modulesCache = null;

    public function __construct(
        private readonly ModuleDiscoveryService $modules,
    ) {}

    public function configuredSources(): array
    {
        return collect($this->configs())
            ->flatMap(function (array $config, string $packageKey) {
                return collect($config['configured_sources'] ?? [])
                    ->mapWithKeys(fn (array $source, string $key) => [
                        Str::slug($packageKey.'-'.$key, '-') => $source,
                    ]);
            })
            ->all();
    }

    private function configs(): array
    {
        if ($this->configs !== null) {
            return $this->configs;
        }

        return $this->configs = collect($this->enabledPackages())
            ->mapWithKeys(function (array $package) {
                $config = $this->configFromPath($package['path']);

                return $config ? [$package['key'] => $config] : [];
            })
            ->all();
    }

    private function enabledPackages(): array
    {
        return $this->enabledModules();
    }

    private function enabledModules(): array
    {
        if ($this->modulesCache !== null) {
            return $this->modulesCache;
        }

        if (! Schema::hasTable('installed_packages')) {
            return $this->modulesCache = [];
        }

        return $this->modulesCache = collect(
            app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE)
        )
            ->map(fn (string $slug) => [
                'key' => 'module-'.Str::slug($slug),
                'path' => $this->modules->modulePath($slug),
            ])
            ->all();
    }

    private function configFromPath(string $packagePath): array
    {
        $path = $packagePath.DIRECTORY_SEPARATOR.'Config'.DIRECTORY_SEPARATOR.'sitemap.php';

        if (! File::isFile($path)) {
            return [];
        }

        try {
            $config = require $path;

            return is_array($config) ? $config : [];
        } catch (Throwable $exception) {
            report($exception);

            return [];
        }
    }
}
