<?php

namespace App\Support\Runtime;

use App\Models\InstalledPackage;
use App\Models\SystemUpdate;
use App\Services\SystemUpdateService;
use Illuminate\Support\Str;
use Throwable;

class RuntimeLicensedPackageUpdater
{
    /** Catalog collection => package type. */
    private const COLLECTIONS = [
        'modules' => InstalledPackage::TYPE_MODULE,
        'addons' => InstalledPackage::TYPE_ADDON,
        'themes' => InstalledPackage::TYPE_THEME,
    ];

    public function __construct(
        private readonly RuntimePackageCatalog $catalog,
        private readonly RuntimePackageInstaller $installer,
        private readonly SystemUpdateService $updates,
    ) {}

    /**
     * Install missing licensed modules and add-ons and update only packages with a newer release.
     * Themes are never installed automatically: the admin chooses them, so only installed ones update.
     *
     * @return array{
     *     installed: array<int, array{type: string, slug: string, version: string}>,
     *     updated: array<int, array{type: string, slug: string, version: string}>,
     *     unchanged: array<int, array{type: string, slug: string, version: string}>,
     *     skipped: array<int, array{type: string, slug: string, reason: string}>,
     *     failed: array<int, array{type: string, slug: string, message: string}>
     * }
     */
    public function sync(string $domain, bool $includeMissing = true): array
    {
        $result = [
            'installed' => [],
            'updated' => [],
            'unchanged' => [],
            'skipped' => [],
            'failed' => [],
        ];

        try {
            $catalog = $this->catalog->get($domain, true);
        } catch (Throwable $exception) {
            report($exception);
            $result['failed'][] = [
                'type' => 'catalog',
                'slug' => 'licensed-packages',
                'message' => $exception->getMessage(),
            ];

            return $result;
        }

        $installed = InstalledPackage::query()
            ->installed()
            ->get()
            ->keyBy(fn (InstalledPackage $package): string => $package->package_type.':'.$package->slug);

        foreach (self::COLLECTIONS as $collection => $type) {
            foreach (($catalog[$collection] ?? []) as $package) {
                $slug = Str::slug((string) ($package['slug'] ?? ''));
                $this->syncPackage(
                    $result,
                    $type,
                    (array) $package,
                    $domain,
                    $includeMissing && $type !== InstalledPackage::TYPE_THEME,
                    $installed->get($type.':'.$slug),
                );
            }
        }

        return $result;
    }

    public function appendToUpdateResult(array $result, string $domain): array
    {
        $packageSync = $this->sync($domain, false);
        $changedPackages = count($packageSync['installed']) + count($packageSync['updated']);
        $failedPackages = count($packageSync['failed']);

        $result['package_sync'] = $packageSync;
        $result['partial_success'] = $failedPackages > 0;
        $result['message'] = rtrim((string) ($result['message'] ?? 'Core updated successfully.'), '.').'. '
            .$changedPackages.' installed component(s) updated.';

        if ($failedPackages > 0) {
            $result['message'] .= ' '.$failedPackages.' package(s) could not be updated; review the update result and retry.';
        }

        if (isset($result['update_log_id'])) {
            $log = SystemUpdate::query()->find($result['update_log_id']);

            if ($log !== null) {
                $log->update([
                    'message' => $result['message'],
                    'metadata' => array_replace((array) ($log->metadata ?? []), ['package_sync' => $packageSync]),
                ]);
            }
        }

        return $result;
    }

    public function availableUpdates(string $domain, bool $force = true): array
    {
        $catalog = $this->catalog->get($domain, $force);
        $appVersion = $this->updates->currentVersion();
        $installed = InstalledPackage::query()
            ->installed()
            ->get(['package_type', 'slug', 'version'])
            ->keyBy(fn (InstalledPackage $package): string => $package->package_type.':'.$package->slug);
        $updates = [];

        foreach (self::COLLECTIONS as $collection => $type) {
            foreach (($catalog[$collection] ?? []) as $package) {
                $slug = Str::slug((string) ($package['slug'] ?? ''));
                $current = $installed->get($type.':'.$slug);
                $latest = ltrim((string) ($package['latest_version'] ?? ''), 'vV');

                if ($current === null || $latest === '' || ! ($package['entitled'] ?? false)
                    || ($package['expired'] ?? false) || ! ($package['can_download'] ?? false)
                    || (filled($package['minimum_app_version'] ?? null)
                        && version_compare($appVersion, ltrim((string) $package['minimum_app_version'], 'vV'), '<'))
                    || (filled($package['minimum_php_version'] ?? null)
                        && version_compare(PHP_VERSION, ltrim((string) $package['minimum_php_version'], 'vV'), '<'))
                    || version_compare(ltrim((string) $current->version, 'vV'), $latest, '>=')) {
                    continue;
                }

                $updates[] = [
                    'type' => $type,
                    'slug' => $slug,
                    'name' => (string) ($package['name'] ?? $slug),
                    'current_version' => (string) $current->version,
                    'latest_version' => $latest,
                ];
            }
        }

        return [
            'total' => count($updates),
            ...array_map(
                fn (string $type): int => count(array_filter($updates, fn (array $package): bool => $package['type'] === $type)),
                self::COLLECTIONS
            ),
            'items' => $updates,
        ];
    }

    private function syncPackage(
        array &$result,
        string $type,
        array $package,
        string $domain,
        bool $includeMissing,
        ?InstalledPackage $installed,
    ): void {
        $slug = Str::slug((string) ($package['slug'] ?? ''));

        if ($slug === '' || ! ($package['entitled'] ?? false) || ($package['expired'] ?? false)) {
            return;
        }

        if ($installed === null && ! $includeMissing) {
            return;
        }

        if (! ($package['can_download'] ?? false)) {
            $result['skipped'][] = [
                'type' => $type,
                'slug' => $slug,
                'reason' => 'No published release is available.',
            ];

            return;
        }

        $latestVersion = ltrim((string) ($package['latest_version'] ?? ''), 'vV');

        if ($latestVersion === '') {
            $result['skipped'][] = [
                'type' => $type,
                'slug' => $slug,
                'reason' => 'The published release has no version.',
            ];

            return;
        }

        if ($installed !== null && version_compare(ltrim((string) $installed->version, 'vV'), $latestVersion, '>=')) {
            $result['unchanged'][] = [
                'type' => $type,
                'slug' => $slug,
                'version' => (string) $installed->version,
            ];

            return;
        }

        try {
            $record = $this->installer->install(
                $type,
                $slug,
                $domain,
                $latestVersion,
                $package['expires_at'] ?? null,
                preferLocalFiles: $installed === null,
            );
            $result[$installed === null ? 'installed' : 'updated'][] = [
                'type' => $type,
                'slug' => $record->slug,
                'version' => $record->version,
            ];
        } catch (Throwable $exception) {
            report($exception);
            $result['failed'][] = [
                'type' => $type,
                'slug' => $slug,
                'message' => $exception->getMessage(),
            ];
        }
    }
}
