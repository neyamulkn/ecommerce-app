<?php

namespace App\Services\Installation;

use App\Services\Modules\ModuleDiscoveryService;
use App\Services\Packages\PackageDemoDataService;
use App\Services\Theme\InstallThemeActivator;
use App\Support\Runtime\AuthorityClient;
use App\Support\Runtime\AuthorityRejectedException;
use App\Support\Runtime\CertificateVerifier;
use App\Support\Runtime\LocalInstallMode;
use App\Support\Runtime\RuntimeAccess;
use App\Support\Runtime\RuntimePackageCatalog;
use App\Support\Runtime\RuntimePackageInstaller;
use App\Support\Runtime\RuntimeState;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Throwable;

class InstallationService
{
    /** The theme a local install (no license catalog) starts on. */
    private const LOCAL_THEME = 'gofly';

    public function __construct(
        private readonly RuntimeState $state,
        private readonly CertificateVerifier $verifier,
        private readonly RuntimeAccess $access,
        private readonly RuntimePackageCatalog $catalog,
        private readonly RuntimePackageInstaller $packages,
        private readonly ProjectInstallationSetup $projectSetup,
        private readonly PackageDemoDataService $demoData,
        private readonly AuthorityClient $authority,
        private readonly InstallThemeActivator $installTheme,
        private readonly ModuleDiscoveryService $modules,
    ) {}

    public function finalize(array $admin, string $domain): void
    {
        $state = $this->state->read();

        if (($state['status'] ?? null) !== 'configured') {
            throw new RuntimeException('Application configuration must be completed first.');
        }

        $localInstall = LocalInstallMode::enabled();
        $certificate = (string) ($state['certificate'] ?? '');
        $signature = (string) ($state['signature'] ?? '');
        $certificatePayload = $localInstall ? [] : $this->verifier->verify(
            $certificate,
            $signature,
            $domain,
            (string) ($state['installation_id'] ?? ''),
        );

        $lockPath = storage_path('app/.runtime/install.lock');
        $lock = fopen($lockPath, 'c+');

        if ($lock === false || ! flock($lock, LOCK_EX | LOCK_NB)) {
            throw new RuntimeException('Another installation process is already running.');
        }

        try {
            @set_time_limit(0);
            $catalogUnavailable = false;

            try {
                // A local install has no license catalog: it starts on the bundled theme, and
                // further modules are installed from Module Manager.
                $catalog = $localInstall
                    ? ['modules' => [], 'addons' => [], 'install_theme' => self::LOCAL_THEME]
                    : $this->catalog->get($domain, true);
            } catch (AuthorityRejectedException $exception) {
                throw $exception;
            } catch (Throwable $exception) {
                report($exception);
                $catalog = ['modules' => [], 'addons' => []];
                $catalogUnavailable = true;
            }

            $this->callArtisan('migrate', ['--force' => true]);
            $this->callArtisan('db:seed', ['--force' => true]);

            DB::transaction(fn () => $this->projectSetup->configure($admin, $state));

            $this->projectSetup->preparePublicStorage();

            $this->callArtisan('optimize:clear');

            $packageResult = $this->installEntitledPackages($catalog, $domain);
            $installedPackages = $packageResult['installed'];
            $skippedPackages = $packageResult['skipped'];

            if ($catalogUnavailable && ! empty($certificatePayload['packages'])) {
                $skippedPackages[] = [
                    'type' => 'catalog',
                    'slug' => 'licensed-packages',
                    'name' => 'Licensed components',
                    'reason' => 'The package catalog was unavailable during setup.',
                ];
            }

            if ($admin['include_demo_data'] ?? false) {
                array_push($skippedPackages, ...$this->seedDemoData([
                    ...$this->requiredModules(),
                    ...$installedPackages,
                ]));
            }

            // Last, so the theme sees every installed module (its adapters) and adds its demo menus and pages.
            if ($skippedTheme = $this->installTheme->activate($catalog, $domain)) {
                $skippedPackages[] = $skippedTheme;
            }

            $now = time();

            $this->state->merge([
                'status' => 'installed',
                'installed_at' => now()->toIso8601String(),
                'installed_version' => (string) config('runtime.release', '1.0.0'),
                'demo_data_installed' => (bool) ($admin['include_demo_data'] ?? false),
                'authority_reference' => $certificatePayload['activation_id'] ?? null,
                'entitlements' => array_values($certificatePayload['entitlements'] ?? ['core']),
                'packages' => array_values($certificatePayload['packages'] ?? []),
                'installed_packages' => $installedPackages,
                'skipped_packages' => $skippedPackages,
                'validation' => $localInstall
                    ? ['status' => 'local', 'valid_until' => 0]
                    : $this->access->snapshot($certificatePayload, $certificate, $signature, $domain),
                'heartbeat' => [
                    'last_success_at' => $now,
                    'last_attempt_at' => $now,
                    'next_check_at' => $now + (max(1, (int) config('runtime.heartbeat_interval_hours', 12)) * 3600),
                    'failed_attempts' => 0,
                    'last_result' => 'activated',
                ],
            ]);

            if (! $localInstall) {
                try {
                    $this->authority->installationCompleted($this->state->read(), $domain, $admin);
                } catch (Throwable $exception) {
                    report($exception);
                }
            }
        } finally {
            if (is_resource($lock)) {
                flock($lock, LOCK_UN);
                fclose($lock);
            }
        }
    }

    /**
     * @param  array{modules: array<int, array<string, mixed>>, addons: array<int, array<string, mixed>>}  $catalog
     * @return array{
     *     installed: array<int, array{type: string, slug: string, version: string}>,
     *     skipped: array<int, array{type: string, slug: string, name: string, reason: string}>
     * }
     */
    private function installEntitledPackages(array $catalog, string $domain): array
    {
        $installed = [];
        $skipped = [];

        foreach (['modules', 'addons'] as $collection) {
            $type = $collection === 'modules' ? 'module' : 'addon';

            foreach ($catalog[$collection] as $package) {
                if (! ($package['entitled'] ?? false) || ($package['expired'] ?? false)) {
                    continue;
                }

                $slug = (string) ($package['slug'] ?? '');
                $name = (string) ($package['name'] ?? $slug);
                $version = (string) ($package['latest_version'] ?? '');

                if (! ($package['can_download'] ?? false) || $version === '') {
                    $skipped[] = [
                        'type' => $type,
                        'slug' => $slug,
                        'name' => $name,
                        'reason' => 'No downloadable version is available yet.',
                    ];

                    continue;
                }

                try {
                    $record = $this->packages->install(
                        $type,
                        $slug,
                        $domain,
                        $version,
                        $package['expires_at'] ?? null,
                    );
                    $installed[] = [
                        'type' => $type,
                        'slug' => $record->slug,
                        'version' => $record->version,
                    ];
                } catch (Throwable $exception) {
                    report($exception);
                    $skipped[] = [
                        'type' => $type,
                        'slug' => $slug,
                        'name' => $name,
                        'reason' => 'Installation failed. Retry from Module Manager.',
                    ];
                }
            }
        }

        return ['installed' => $installed, 'skipped' => $skipped];
    }

    /**
     * Sample data is optional, so a package whose samples fail is reported and the installation still completes.
     *
     * @param  array<int, array{type: string, slug: string, version: string}>  $installedPackages
     * @return array<int, array{type: string, slug: string, name: string, reason: string}>
     */
    private function seedDemoData(array $installedPackages): array
    {
        $this->callArtisan('db:seed', [
            '--class' => $this->projectSetup->demoSeeder(),
            '--force' => true,
        ]);

        $skipped = [];

        foreach ($installedPackages as $package) {
            try {
                $this->demoData->seed($package['type'], $package['slug']);
            } catch (Throwable $exception) {
                report($exception);
                $skipped[] = [
                    'type' => $package['type'],
                    'slug' => $package['slug'],
                    'name' => $package['slug'],
                    'reason' => 'Sample data could not be added. The package itself is installed.',
                ];
            }
        }

        return $skipped;
    }

    /**
     * Required modules (Ecommerce) are installed by the database seeders, not from the catalog,
     * so their sample data is offered here too.
     *
     * @return list<array{type: string, slug: string, version: string}>
     */
    private function requiredModules(): array
    {
        return array_map(
            fn (string $slug): array => ['type' => 'module', 'slug' => $slug, 'version' => ''],
            $this->modules->requiredSlugs(),
        );
    }

    private function callArtisan(string $command, array $arguments = []): void
    {
        $exitCode = Artisan::call($command, $arguments);

        if ($exitCode !== 0) {
            $output = trim(Artisan::output());
            throw new RuntimeException($output !== '' ? $output : "The {$command} command failed.");
        }
    }
}
