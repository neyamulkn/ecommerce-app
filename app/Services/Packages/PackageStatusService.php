<?php

namespace App\Services\Packages;

use App\Models\InstalledPackage;
use App\Services\Addons\AddonDiscoveryService;
use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class PackageStatusService
{
    private const CACHE_KEY = 'packages.runtime-state.v1';

    private ?Collection $packages = null;

    private ?bool $tableExists = null;

    /** @var array<string, bool> */
    private array $present = [];

    public function isInstalled(string $slug): bool
    {
        $package = $this->find($slug);

        return $package !== null && $package['status'] !== InstalledPackage::STATUS_UNINSTALLED;
    }

    public function isEnabled(string $slug): bool
    {
        return ($this->find($slug)['status'] ?? null) === InstalledPackage::STATUS_ENABLED;
    }

    public function isRuntimeAllowed(string $slug): bool
    {
        $package = $this->find($slug);

        return $package !== null && $this->runtimeAllowed($package);
    }

    public function find(string $slug): ?array
    {
        return $this->packages()->get($this->normalizeSlug($slug));
    }

    public function enabledSlugs(?string $packageType = null): array
    {
        return $this->runtimePackages($packageType)->pluck('slug')->values()->all();
    }

    public function runtimePackages(?string $packageType = null): Collection
    {
        return $this->packages()
            ->when($packageType, fn (Collection $packages) => $packages->where('package_type', $packageType))
            ->filter(fn (array $package): bool => $this->runtimeAllowed($package))
            ->values();
    }

    public function forget(): void
    {
        $this->packages = null;
        $this->tableExists = null;
        Cache::forget(self::CACHE_KEY);
    }

    private function packages(): Collection
    {
        if ($this->packages !== null) {
            return $this->packages;
        }

        if (! $this->tableExists()) {
            return $this->packages = collect();
        }

        $rows = Cache::remember(
            self::CACHE_KEY,
            now()->addMinutes(30),
            fn (): array => InstalledPackage::query()
                ->get([
                    'id',
                    'package_type',
                    'slug',
                    'name',
                    'status',
                    'scope',
                    'module_slug',
                    'source',
                    'metadata',
                    'entitlement_status',
                    'entitled_until',
                    'sort_order',
                ])
                ->map(fn (InstalledPackage $package): array => [
                    'id' => $package->id,
                    'package_type' => $package->package_type,
                    'slug' => $this->normalizeSlug($package->slug),
                    'name' => $package->name,
                    'status' => $package->status,
                    'scope' => $package->scope,
                    'module_slug' => $package->module_slug ? $this->normalizeSlug($package->module_slug) : null,
                    'source' => $package->source,
                    'metadata' => is_array($package->metadata) ? $package->metadata : [],
                    'entitlement_status' => $package->entitlement_status,
                    'entitled_until' => optional($package->entitled_until)->getTimestamp(),
                    'sort_order' => (int) $package->sort_order,
                ])
                ->all(),
        );

        return $this->packages = collect($rows)->keyBy('slug');
    }

    private function runtimeAllowed(array $package, array $checking = []): bool
    {
        if (($package['status'] ?? null) !== InstalledPackage::STATUS_ENABLED || ! $this->filesPresent($package)) {
            return false;
        }

        if (in_array($package['source'] ?? 'local', ['authority', 'marketplace'], true)) {
            if (in_array($package['entitlement_status'] ?? null, [
                InstalledPackage::ENTITLEMENT_EXPIRED,
                InstalledPackage::ENTITLEMENT_REVOKED,
                InstalledPackage::ENTITLEMENT_BLOCKED,
                InstalledPackage::ENTITLEMENT_VERIFICATION_REQUIRED,
            ], true)) {
                return false;
            }

            if (($package['entitled_until'] ?? null) !== null && (int) $package['entitled_until'] <= time()) {
                return false;
            }
        }

        if (($package['scope'] ?? null) !== 'module' || empty($package['module_slug'])) {
            return true;
        }

        $parentSlug = $this->normalizeSlug((string) $package['module_slug']);

        if (isset($checking[$parentSlug])) {
            return false;
        }

        $parent = $this->packages()->get($parentSlug);

        return $parent !== null && $this->runtimeAllowed($parent, [...$checking, $parentSlug => true]);
    }

    /**
     * A package can be licensed and enabled while its files are not on this site (not downloaded yet, or removed).
     * It is skipped instead of failing every request; a warning is logged once a day until the files are added.
     */
    private function filesPresent(array $package): bool
    {
        $slug = (string) ($package['slug'] ?? '');

        if (! isset($this->present[$slug])) {
            $this->present[$slug] = match ($package['package_type'] ?? null) {
                InstalledPackage::TYPE_MODULE => app(ModuleDiscoveryService::class)->has($slug),
                // A store theme is the folder resources/js/themes/<Key> whose key slugs to the record's slug.
                InstalledPackage::TYPE_THEME => $this->themeFilesPresent($slug),
                default => app(AddonDiscoveryService::class)->has($slug),
            };

            if (! $this->present[$slug] && Cache::add('packages.missing-files-warned.'.$slug, true, now()->addDay())) {
                Log::warning('An enabled package is skipped because its files are not on this site.', [
                    'package' => $slug,
                    'type' => $package['package_type'] ?? null,
                ]);
            }
        }

        return $this->present[$slug];
    }

    private function themeFilesPresent(string $slug): bool
    {
        $wanted = str_replace('-', '', Str::slug($slug));

        return collect(File::directories(resource_path('js/themes')))
            ->contains(fn (string $directory): bool => str_replace('-', '', Str::slug(basename($directory))) === $wanted
                && File::isFile($directory.DIRECTORY_SEPARATOR.'theme.json'));
    }

    private function tableExists(): bool
    {
        return $this->tableExists ??= Schema::hasTable('installed_packages');
    }

    private function normalizeSlug(string $slug): string
    {
        return Str::slug(Str::snake(trim($slug), ' '));
    }
}
