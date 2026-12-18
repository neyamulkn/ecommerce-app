<?php

namespace App\Services\Packages;

use App\Models\InstalledPackage;
use App\Services\Addons\AddonInstallerService;
use App\Services\Modules\ModuleInstallerService;
use App\Support\Runtime\CertificateVerifier;
use App\Support\Runtime\RuntimeAccess;
use App\Support\Runtime\RuntimeState;
use Illuminate\Support\Carbon;
use RuntimeException;
use Throwable;

class PackageLifecycleService
{
    public function __construct(
        private readonly PackageDiscoveryService $discovery,
        private readonly ModuleInstallerService $modules,
        private readonly AddonInstallerService $addons,
        private readonly PackageStatusService $status,
        private readonly RuntimeState $state,
        private readonly RuntimeAccess $access,
        private readonly CertificateVerifier $verifier,
    ) {}

    public function install(string $slug, string $source = 'local'): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        // Required modules ship with the platform, so they need no license entitlement.
        $entitlement = $source === 'local' && ! ($manifest['required'] ?? false)
            ? $this->localEntitlement($manifest['package_type'], $manifest['slug'])
            : null;
        $source = $entitlement === null ? $source : 'authority';
        $package = $this->installer($manifest['package_type'])->install($manifest['slug'], $source);
        if ($entitlement !== null) {
            $this->applyEntitlement($package, $entitlement);
        }
        $this->status->forget();

        return $package;
    }

    public function enable(string $slug): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $existing = InstalledPackage::query()
            ->where('package_type', $manifest['package_type'])
            ->where('slug', $manifest['slug'])
            ->first();

        if ($existing === null || $existing->status === InstalledPackage::STATUS_UNINSTALLED) {
            if ($this->localEntitlement($manifest['package_type'], $manifest['slug']) !== null) {
                return $this->install($slug);
            }
        }

        $package = $this->installer($manifest['package_type'])->enable($manifest['slug']);
        $this->status->forget();

        return $package;
    }

    public function disable(string $slug): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $package = $this->installer($manifest['package_type'])->disable($manifest['slug']);
        $this->status->forget();

        return $package;
    }

    public function update(string $slug, string $source = 'local'): InstalledPackage
    {
        return $this->install($slug, $source);
    }

    public function uninstall(string $slug, bool $deleteData = false): InstalledPackage
    {
        $manifest = $this->discovery->manifest($slug);
        $package = $this->installer($manifest['package_type'])->uninstall($manifest['slug'], $deleteData);
        $this->status->forget();

        return $package;
    }

    private function installer(string $packageType): ModuleInstallerService|AddonInstallerService
    {
        return $packageType === InstalledPackage::TYPE_MODULE ? $this->modules : $this->addons;
    }

    /**
     * Development bypass for package license checks; only honoured in the local environment.
     */
    public static function skipsLicenseCheck(): bool
    {
        return app()->environment('local') && (bool) config('runtime.skip_package_license_check', false);
    }

    private function localEntitlement(string $type, string $slug): ?array
    {
        $state = $this->state->read();

        if (! config('runtime.enabled', true)
            || ($state['status'] ?? null) !== 'installed'
            || self::skipsLicenseCheck()) {
            return null;
        }

        $domain = app()->runningInConsole()
            ? (string) ($state['validation']['domain'] ?? '')
            : request()->getHost();

        if (! $this->access->isUsable($state, $domain)) {
            throw new RuntimeException('Sync the license before installing or enabling this package.');
        }

        try {
            $claims = $this->verifier->verify(
                (string) ($state['certificate'] ?? ''),
                (string) ($state['signature'] ?? ''),
                $domain,
                (string) ($state['installation_id'] ?? ''),
                true,
            );
        } catch (Throwable $exception) {
            throw new RuntimeException('Sync the license before installing or enabling this package.', 0, $exception);
        }

        foreach ((array) ($claims['packages'] ?? []) as $package) {
            if (! is_array($package)
                || ($package['type'] ?? null) !== $type
                || ($package['slug'] ?? null) !== $slug) {
                continue;
            }

            $expiresAt = $package['expires_at'] ?? null;

            try {
                $notExpired = $expiresAt === null || Carbon::parse((string) $expiresAt)->isFuture();
            } catch (Throwable) {
                $notExpired = false;
            }

            if (($package['active'] ?? false) === true && $notExpired) {
                return $package;
            }
        }

        throw new RuntimeException('This package is not active on this license.');
    }

    private function applyEntitlement(InstalledPackage $package, array $entitlement): void
    {
        $package->forceFill([
            'source' => 'authority',
            'entitlement_status' => InstalledPackage::ENTITLEMENT_ACTIVE,
            'entitled_until' => $entitlement['expires_at'] ?? null,
            'entitlement_last_verified_at' => now(),
        ])->save();
    }
}
