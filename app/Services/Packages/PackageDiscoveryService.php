<?php

namespace App\Services\Packages;

use App\Models\InstalledPackage;
use App\Services\Addons\AddonDiscoveryService;
use App\Services\Modules\ModuleDiscoveryService;
use RuntimeException;

class PackageDiscoveryService
{
    public function __construct(
        private readonly ModuleDiscoveryService $modules,
        private readonly AddonDiscoveryService $addons,
    ) {}

    /** Packages the admin can manage. Required modules are core features, so they are not listed. */
    public function availablePackages(): array
    {
        return collect([
            ...collect($this->modules->availableModules())
                ->reject(fn (array $package): bool => $package['required'])
                ->map(fn (array $package): array => [
                    ...$package,
                    'package_type' => InstalledPackage::TYPE_MODULE,
                ])
                ->all(),
            ...collect($this->addons->availableAddons())
                ->map(fn (array $package): array => [
                    ...$package,
                    'package_type' => InstalledPackage::TYPE_ADDON,
                ])
                ->all(),
        ])
            ->groupBy('slug')
            ->map(function ($matches, string $slug): array {
                if ($matches->count() !== 1) {
                    throw new RuntimeException("Package slug [{$slug}] exists in more than one source folder.");
                }

                return $matches->first();
            })
            ->sortBy([
                ['sort_order', 'asc'],
                ['name', 'asc'],
            ])
            ->values()
            ->all();
    }

    public function manifest(string $slug): array
    {
        $matches = [];

        foreach ([
            InstalledPackage::TYPE_MODULE => fn () => $this->modules->manifest($slug),
            InstalledPackage::TYPE_ADDON => fn () => $this->addons->manifest($slug),
        ] as $type => $resolver) {
            try {
                $matches[] = [
                    ...$resolver(),
                    'package_type' => $type,
                ];
            } catch (RuntimeException) {
                continue;
            }
        }

        if (count($matches) > 1) {
            throw new RuntimeException("Package slug [{$slug}] exists in both Modules and Addons.");
        }

        if ($matches === []) {
            throw new RuntimeException("Package [{$slug}] was not found.");
        }

        return $matches[0];
    }

    public function path(string $slug): string
    {
        return (string) $this->manifest($slug)['path'];
    }
}
