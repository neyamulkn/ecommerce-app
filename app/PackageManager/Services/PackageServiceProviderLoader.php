<?php

namespace App\PackageManager\Services;

use App\Models\InstalledPackage;
use App\Services\Addons\AddonDiscoveryService;
use App\Services\Modules\ModuleDiscoveryService;
use App\Services\Packages\PackageStatusService;
use Illuminate\Contracts\Foundation\Application;
use Throwable;

class PackageServiceProviderLoader
{
    public function __construct(
        private readonly Application $app,
        private readonly ModuleDiscoveryService $modules,
        private readonly AddonDiscoveryService $addons,
        private readonly PackageStatusService $packages,
    ) {}

    public function registerEnabledProviders(): void
    {
        try {
            $this->packages->runtimePackages()->each(function (array $package): void {
                try {
                    $manifest = $package['package_type'] === InstalledPackage::TYPE_MODULE
                        ? $this->modules->manifest($package['slug'])
                        : $this->addons->manifest($package['slug']);
                    $this->registerProvider($manifest['provider'] ?? null);
                } catch (Throwable $exception) {
                    report($exception);
                }
            });
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    private function registerProvider(?string $provider): void
    {
        if (! $provider || ! class_exists($provider)) {
            return;
        }

        $this->app->register($provider);
    }
}
