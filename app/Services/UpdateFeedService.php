<?php

namespace App\Services;

use App\Models\UpdateInstallation;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class UpdateFeedService
{
    public function __construct(
        protected UpdateInstallationService $updateInstallationService
    ) {}

    public function releases(): Collection
    {
        return collect(config('system_updates.releases', []))
            ->map(function (array $release): array {
                $packageBaseUrl = rtrim((string) config('system_updates.package_base_url', '/version-file'), '/');
                $package = ltrim((string) ($release['package'] ?? ''), '/');

                return [
                    'version' => (string) ($release['target_version'] ?? ''),
                    'min_required_version' => (string) ($release['min_required_version'] ?? '1.0.0'),
                    'package' => $package,
                    'download_url' => (string) ($release['download_url'] ?? ($packageBaseUrl !== '' && $package !== '' ? "{$packageBaseUrl}/{$package}" : '')),
                    'changelog' => array_values($release['changelog'] ?? []),
                    'instructions' => array_values($release['instructions'] ?? []),
                ];
            })
            ->filter(fn (array $release) => $release['version'] !== '')
            ->sort($this->versionSorter())
            ->values();
    }

    public function latestRelease(): ?array
    {
        return $this->releases()->last();
    }

    public function nextReleaseFor(string $currentVersion): ?array
    {
        return $this->releases()
            ->first(fn (array $release) => version_compare($release['version'], $currentVersion, '>'));
    }

    public function requiredVersionsBetween(string $currentVersion, string $targetVersion): array
    {
        return $this->releases()
            ->filter(function (array $release) use ($currentVersion, $targetVersion): bool {
                return version_compare($release['version'], $currentVersion, '>')
                    && version_compare($release['version'], $targetVersion, '<=');
            })
            ->pluck('version')
            ->values()
            ->all();
    }

    public function validatePurchaseCode(?string $purchaseCode): void
    {
        if (blank($purchaseCode)) {
            throw ValidationException::withMessages([
                'purchase_code' => ['Purchase code is required to check for updates.'],
            ]);
        }

    }

    public function resolveInstallation(string $purchaseCode, ?string $domain, string $currentVersion, array $metadata = []): UpdateInstallation
    {
        if (blank($domain)) {
            throw ValidationException::withMessages([
                'domain' => ['Domain is required to check for updates.'],
            ]);
        }

        $installation = $this->updateInstallationService->findForValidation($purchaseCode, $domain);

        if ($installation) {
            if (! empty($metadata['customer_name']) || ! empty($metadata['customer_email'])) {
                $installation->fill([
                    'customer_name' => $metadata['customer_name'] ?: $installation->customer_name,
                    'customer_email' => $metadata['customer_email'] ?: $installation->customer_email,
                ])->save();
            }

            return $installation->refresh();
        }

        $purchaseCodeMatch = $this->updateInstallationService->findByPurchaseCode($purchaseCode);

        if ($purchaseCodeMatch) {
            throw ValidationException::withMessages([
                'domain' => ['This domain is not authorized for the provided purchase code.'],
            ]);
        }

        $this->updateInstallationService->createPendingInstallation(
            $purchaseCode,
            (string) $domain,
            $currentVersion,
            $metadata['ip_address'] ?? null
        );

        throw ValidationException::withMessages([
            'activation_status' => ['This installation has been registered and is waiting for author activation.'],
        ]);
    }

    public function validateActivationStatus(UpdateInstallation $installation): void
    {
        $status = strtolower(trim((string) $installation->activation_status));

        if ($status === UpdateInstallationService::STATUS_ACTIVE) {
            return;
        }

        if ($status === UpdateInstallationService::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'activation_status' => ['Your installation is pending author approval for automatic updates.'],
            ]);
        }

        if ($status === UpdateInstallationService::STATUS_BLOCKED) {
            throw ValidationException::withMessages([
                'activation_status' => ['Your installation has been blocked from receiving automatic updates.'],
            ]);
        }

        throw ValidationException::withMessages([
            'activation_status' => ['Your purchase code is not activated for automatic updates.'],
        ]);
    }

    public function validateCurrentVersion(string $currentVersion): void
    {
        if (blank($currentVersion)) {
            throw ValidationException::withMessages([
                'current_version' => ['Current version is required to check for updates.'],
            ]);
        }

        $latest = $this->latestRelease();

        if ($latest && version_compare($currentVersion, $latest['version'], '>')) {
            throw ValidationException::withMessages([
                'current_version' => ['This installation version is newer than the author update server version.'],
            ]);
        }
    }

    public function buildNextReleasePayload(string $currentVersion, string $purchaseCode, ?string $domain = null, array $metadata = []): array
    {
        $this->validatePurchaseCode($purchaseCode);
        $installation = $this->resolveInstallation($purchaseCode, $domain, $currentVersion, $metadata);
        $this->validateActivationStatus($installation);
        $this->validateCurrentVersion($currentVersion);
        $this->updateInstallationService->recordCheck($installation, $currentVersion, $metadata['ip_address'] ?? null);

        $latest = $this->latestRelease();
        $nextRelease = $this->nextReleaseFor($currentVersion);

        if (! $latest) {
            return [
                'status' => false,
                'message' => 'No releases are configured on the update server.',
                'latest_version' => $currentVersion,
                'next_version' => null,
                'download_url' => null,
                'changelog' => [],
                'instructions' => [],
            ];
        }

        if (! $nextRelease) {
            return [
                'status' => true,
                'message' => 'You already have the latest version installed.',
                'latest_version' => $latest['version'],
                'next_version' => null,
                'min_required_version' => null,
                'download_url' => null,
                'changelog' => [],
                'instructions' => [],
            ];
        }

        return [
            'status' => true,
            'message' => 'Next update package is available.',
            'latest_version' => $latest['version'],
            'next_version' => $nextRelease['version'],
            'version' => $nextRelease['version'],
            'min_required_version' => $nextRelease['min_required_version'],
            'package' => $nextRelease['package'],
            'download_url' => $nextRelease['download_url'],
            'changelog' => $nextRelease['changelog'],
            'instructions' => $nextRelease['instructions'],
        ];
    }

    /**
     * @return callable(array, array): int
     */
    protected function versionSorter(): callable
    {
        return fn (array $left, array $right): int => version_compare($left['version'], $right['version']);
    }
}
