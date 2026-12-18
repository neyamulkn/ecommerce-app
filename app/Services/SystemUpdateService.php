<?php

namespace App\Services;

use App\Models\Backup;
use App\Models\SystemUpdate;
use App\Models\User;
use App\Services\Backup\BackupManagerService;
use App\Services\Backup\BackupRestoreService;
use Composer\Semver\Semver;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;
use ZipArchive;

class SystemUpdateService
{
    public function __construct(
        protected UpdateFeedService $updateFeedService,
        protected BackupManagerService $backupManagerService,
        protected BackupRestoreService $backupRestoreService,
        protected VendorUpdateService $vendorUpdates,
    ) {}

    public function installFromZip(string $zipPath, string $type = 'manual', ?User $user = null, ?Request $request = null): array
    {
        return $this->withUpdateLock(fn (): array => $this->installPackage($zipPath, $type, $user, $request));
    }

    protected function installPackage(string $zipPath, string $type, ?User $user, ?Request $request): array
    {
        @set_time_limit(0);

        $this->cleanupStaleTempDirectories();

        $tempDirectory = storage_path('app/updates/temp_'.Str::uuid());
        $currentVersion = $this->currentVersion();
        $backup = null;
        $filesCopied = false;
        $maintenanceEnabled = false;
        $rollbackFailed = false;
        $updateLog = SystemUpdate::create([
            'current_version' => $currentVersion,
            'target_version' => $currentVersion,
            'type' => $type,
            'status' => 'pending',
            'backup_status' => 'pending',
            'rollback_status' => 'none',
            'message' => 'Update package received.',
        ]);

        try {
            $manifest = $this->extractAndValidatePackage($zipPath, $tempDirectory, $currentVersion, $type);
            $targetVersion = $manifest['target_version'];

            $updateLog->update([
                'target_version' => $targetVersion,
                'message' => "Installing update package for version {$targetVersion}.",
            ]);

            $preUpdateBackup = $this->backupManagerService->createBeforeUpdate($user, $request);
            $backup = $this->createFileBackup($tempDirectory, $currentVersion, $targetVersion);

            $updateLog->update([
                'backup_status' => 'success',
                'backup_path' => $backup['directory'],
                'metadata' => [
                    'backup' => [
                        'files_count' => count($backup['files']),
                        'existing_files_count' => count($backup['existing_files']),
                        'new_files_count' => count($backup['new_files']),
                    ],
                    'pre_update_backup_id' => $preUpdateBackup?->id,
                    'database_rollback_available' => $preUpdateBackup !== null,
                    'seeders' => $manifest['seeders'],
                ],
            ]);

            $this->enableMaintenanceMode();
            $maintenanceEnabled = true;

            $filesCopied = true;
            $this->replaceVendor($backup);
            $this->copyPackageFiles($backup['files']);

            $this->runArtisanCommand('migrate', ['--force' => true]);

            DB::transaction(function () use ($manifest): void {
                foreach ($manifest['seeders'] as $seeder) {
                    $this->runArtisanCommand('db:seed', ['--class' => $seeder, '--force' => true]);
                }
            });

            $this->runArtisanCommand('optimize:clear');
            if ($backup['vendor'] ?? false) {
                $this->runArtisanCommand('package:discover');
            }

            DB::transaction(function () use ($targetVersion, $updateLog): void {
                SiteSettingService::updateOrCreate('app_version', $targetVersion);

                $updateLog->update([
                    'status' => 'success',
                    'message' => "Updated successfully to v{$targetVersion}.",
                ]);
            });

            $backupCleanup = $this->cleanupOldFileBackups($backup['directory']);

            return [
                'status' => true,
                'message' => "System updated successfully to v{$targetVersion}.",
                'update_log_id' => $updateLog->id,
                'current_version' => $currentVersion,
                'target_version' => $targetVersion,
                'seeders_ran' => $manifest['seeders'],
                'backup_path' => $backup['directory'] ?? null,
                'backup_cleanup' => $backupCleanup,
            ];
        } catch (Throwable $exception) {
            $failureMessage = $exception->getMessage();

            if ($filesCopied && is_array($backup)) {
                try {
                    $this->restoreFileBackup($backup);
                    SiteSettingService::updateOrCreate('app_version', $currentVersion);
                    $this->runArtisanCommand('optimize:clear');
                    if ($backup['vendor'] ?? false) {
                        $this->runArtisanCommand('package:discover');
                    }
                    $failureMessage .= ' File rollback completed from backup.';
                } catch (Throwable $rollbackException) {
                    $rollbackFailed = true;
                    $failureMessage .= ' File rollback failed: '.$rollbackException->getMessage();
                }
            }

            $updateLog->update([
                'status' => 'failed',
                'backup_status' => is_array($backup) && $updateLog->backup_status === 'success' ? 'success' : 'failed',
                'message' => $failureMessage,
            ]);

            throw $exception;
        } finally {
            if ($maintenanceEnabled && ! $rollbackFailed) {
                $this->disableMaintenanceMode();
            }

            $this->cleanupTempDirectory($tempDirectory);
        }
    }

    public function currentVersion(): string
    {
        return (string) site_settings('app_version', '1.0.0');
    }

    public function rollback(SystemUpdate $systemUpdate): array
    {
        return $this->withUpdateLock(fn (): array => $this->rollbackPackage($systemUpdate));
    }

    protected function rollbackPackage(SystemUpdate $systemUpdate): array
    {
        if ($systemUpdate->status !== 'success') {
            throw new RuntimeException('Only a successful update can be rolled back.');
        }

        if ($systemUpdate->rollback_status === 'completed') {
            throw new RuntimeException('This update has already been rolled back.');
        }

        if (blank($systemUpdate->backup_path)) {
            throw new RuntimeException('This update does not have a file backup path.');
        }

        $backup = $this->loadBackupFromLog($systemUpdate);
        $maintenanceEnabled = false;
        $filesRestored = false;
        $preUpdateBackup = $this->preUpdateBackupFor($systemUpdate);

        try {
            $systemUpdate->update([
                'rollback_status' => 'pending',
                'rollback_message' => 'Rollback started.',
            ]);

            $this->enableMaintenanceMode();
            $maintenanceEnabled = true;

            if ($preUpdateBackup && $preUpdateBackup->type === 'database') {
                $this->backupRestoreService->restoreForSystemRollback($preUpdateBackup);
            }

            $this->restoreFileBackup($backup);
            $filesRestored = true;
            SiteSettingService::updateOrCreate('app_version', $systemUpdate->current_version);
            $this->runArtisanCommand('optimize:clear');
            if ($backup['vendor'] ?? false) {
                $this->runArtisanCommand('package:discover');
            }

            $systemUpdate->update([
                'rollback_status' => 'completed',
                'rollback_message' => $preUpdateBackup
                    ? "Rolled back files and database to v{$systemUpdate->current_version}."
                    : "Rolled back files to v{$systemUpdate->current_version}. Database rollback was not available.",
                'rolled_back_at' => now(),
            ]);

            return [
                'status' => true,
                'message' => $preUpdateBackup
                    ? "Update files and database rolled back to v{$systemUpdate->current_version}."
                    : "Update files rolled back to v{$systemUpdate->current_version}. Database rollback was not available.",
                'current_version' => $systemUpdate->target_version,
                'target_version' => $systemUpdate->current_version,
                'database_rollback' => $preUpdateBackup !== null,
            ];
        } catch (Throwable $exception) {
            $systemUpdate->update([
                'rollback_status' => 'failed',
                'rollback_message' => $exception->getMessage(),
            ]);

            throw $exception;
        } finally {
            if ($maintenanceEnabled && $filesRestored) {
                $this->disableMaintenanceMode();
            }
        }
    }

    protected function extractAndValidatePackage(string $zipPath, string $tempDirectory, string $currentVersion, string $type): array
    {
        if (! class_exists(ZipArchive::class)) {
            throw new RuntimeException('PHP ZipArchive extension is required for system updates.');
        }

        if (! File::exists($zipPath)) {
            throw new RuntimeException('Update package could not be found.');
        }

        File::ensureDirectoryExists($tempDirectory);

        $zip = new ZipArchive;
        $opened = $zip->open($zipPath);

        if ($opened !== true) {
            throw new RuntimeException('Unable to open the update ZIP package.');
        }

        try {
            $this->guardArchiveEntries($zip);

            if (! $zip->extractTo($tempDirectory)) {
                throw new RuntimeException('Unable to extract the update ZIP package.');
            }
        } finally {
            $zip->close();
        }

        $manifestPath = $tempDirectory.DIRECTORY_SEPARATOR.'update.json';

        if (! File::exists($manifestPath)) {
            throw new RuntimeException('The update package is missing update.json.');
        }

        $manifest = json_decode((string) File::get($manifestPath), true);

        if (! is_array($manifest)) {
            throw new RuntimeException('The update.json file is invalid.');
        }

        return $this->validateManifest($manifest, $tempDirectory, $currentVersion, $type);
    }

    protected function validateManifest(array $manifest, string $tempDirectory, string $currentVersion, string $type): array
    {
        $targetVersion = (string) ($manifest['target_version'] ?? $manifest['version'] ?? '');
        $minRequiredVersion = (string) ($manifest['min_required_version'] ?? '');
        $seeders = $manifest['seeders'] ?? [];

        if ($targetVersion === '' || $minRequiredVersion === '') {
            throw new RuntimeException('The update.json file must contain target_version and min_required_version.');
        }

        if (version_compare($currentVersion, $targetVersion, '>=')) {
            throw new RuntimeException("Version {$targetVersion} is already installed or older than the current system.");
        }

        if (version_compare($currentVersion, $minRequiredVersion, '<')) {
            throw new RuntimeException("You must update to v{$minRequiredVersion} first before installing v{$targetVersion}.");
        }

        if (array_key_exists('scripts', $manifest) || array_key_exists('cumulative', $manifest)) {
            throw new RuntimeException('This update ZIP uses the old scripts format. Rebuild it with update.json and files/.');
        }

        if ($this->collectPackageFiles($tempDirectory) === []) {
            throw new RuntimeException('The update package does not contain any application files in files/.');
        }

        $this->validateVendorBundle($tempDirectory);

        if (! is_array($seeders) || ! array_is_list($seeders)) {
            throw new RuntimeException('The update.json seeders field must be a list.');
        }

        foreach ($seeders as $seeder) {
            if (! is_string($seeder) || ! Str::startsWith($seeder, 'Database\\Seeders\\')) {
                throw new RuntimeException('The update.json contains an invalid seeder class.');
            }

            $relativePath = str_replace('\\', '/', Str::after($seeder, 'Database\\Seeders\\'));

            if (preg_match('#\A[A-Za-z_][A-Za-z0-9_]*(?:/[A-Za-z_][A-Za-z0-9_]*)*\z#D', $relativePath) !== 1
                || ! File::isFile($tempDirectory.DIRECTORY_SEPARATOR.'files/database/seeders/'.$relativePath.'.php')) {
                throw new RuntimeException("The update seeder [{$seeder}] is missing or invalid in the ZIP package.");
            }
        }

        $manifest = [
            'target_version' => $targetVersion,
            'min_required_version' => $minRequiredVersion,
            'seeders' => array_values(array_unique($seeders)),
        ];

        if ($type === 'manual') {
            $this->ensureManualUpgradeOrder($manifest, $currentVersion);
        }

        return $manifest;
    }

    protected function ensureManualUpgradeOrder(array $manifest, string $currentVersion): void
    {
        $targetVersion = $manifest['target_version'];
        $requiredVersions = $this->updateFeedService->requiredVersionsBetween($currentVersion, $targetVersion);
        $firstRequiredVersion = $requiredVersions[0] ?? $targetVersion;

        if (version_compare($targetVersion, $firstRequiredVersion, '!=')) {
            throw new RuntimeException("You must update to v{$firstRequiredVersion} first before installing v{$targetVersion}.");
        }
    }

    protected function copyPackageFiles(array $files): void
    {
        foreach ($files as $file) {
            File::ensureDirectoryExists(dirname($file['destination']));
            if (! File::copy($file['source'], $file['destination'])) {
                throw new RuntimeException('Unable to replace update file ['.$file['relative_path'].'].');
            }
        }
    }

    protected function createFileBackup(string $tempDirectory, string $currentVersion, string $targetVersion): array
    {
        $files = $this->collectPackageFiles($tempDirectory);
        $backupDirectory = storage_path('app/updates/backups/'.now()->format('Ymd_His').'_'.Str::uuid());

        File::ensureDirectoryExists($backupDirectory);

        $vendor = File::isDirectory($tempDirectory.'/files/vendor');
        if ($vendor) {
            $files = array_values(array_filter($files, fn (array $file): bool => ! Str::startsWith(Str::lower($file['relative_path']), 'vendor/')));
            $this->vendorUpdates->stage($tempDirectory.'/files/vendor', $backupDirectory);
        }

        $existingFiles = [];
        $newFiles = [];

        foreach ($files as $file) {
            if (File::exists($file['destination'])) {
                $backupPath = $backupDirectory.DIRECTORY_SEPARATOR.'files'.DIRECTORY_SEPARATOR.$file['relative_path'];
                File::ensureDirectoryExists(dirname($backupPath));
                if (! File::copy($file['destination'], $backupPath)) {
                    throw new RuntimeException('Unable to back up update file ['.$file['relative_path'].']. No application files were changed.');
                }

                $existingFiles[] = [
                    'relative_path' => $file['relative_path'],
                    'backup_path' => $backupPath,
                    'destination' => $file['destination'],
                ];
            } else {
                $newFiles[] = [
                    'relative_path' => $file['relative_path'],
                    'destination' => $file['destination'],
                ];
            }
        }

        File::put(
            $backupDirectory.DIRECTORY_SEPARATOR.'manifest.json',
            json_encode([
                'created_at' => now()->toIso8601String(),
                'current_version' => $currentVersion,
                'target_version' => $targetVersion,
                'existing_files' => $existingFiles,
                'new_files' => $newFiles,
                'vendor' => $vendor,
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)
        );

        return [
            'directory' => $backupDirectory,
            'files' => $files,
            'existing_files' => $existingFiles,
            'new_files' => $newFiles,
            'vendor' => $vendor,
        ];
    }

    protected function restoreFileBackup(array $backup): void
    {
        $this->restoreVendor($backup);

        foreach ($backup['existing_files'] ?? [] as $file) {
            File::ensureDirectoryExists(dirname($file['destination']));
            if (! File::copy($file['backup_path'], $file['destination'])) {
                throw new RuntimeException('Unable to restore update file ['.$file['relative_path'].'].');
            }
        }

        foreach ($backup['new_files'] ?? [] as $file) {
            if (File::exists($file['destination'])) {
                File::delete($file['destination']);
            }
        }
    }

    protected function loadBackupFromLog(SystemUpdate $systemUpdate): array
    {
        $backupDirectory = $this->validatedBackupDirectory((string) $systemUpdate->backup_path);
        $manifestPath = $backupDirectory.DIRECTORY_SEPARATOR.'manifest.json';

        if (! File::exists($manifestPath)) {
            throw new RuntimeException('The backup manifest could not be found.');
        }

        $manifest = json_decode((string) File::get($manifestPath), true);

        if (! is_array($manifest)) {
            throw new RuntimeException('The backup manifest is invalid.');
        }

        return [
            'directory' => $backupDirectory,
            'existing_files' => $manifest['existing_files'] ?? [],
            'new_files' => $manifest['new_files'] ?? [],
            'vendor' => (bool) ($manifest['vendor'] ?? false),
        ];
    }

    protected function validateVendorBundle(string $tempDirectory): void
    {
        $root = $tempDirectory.'/files';
        if (! File::isDirectory($root.'/vendor')) {
            return;
        }

        foreach (['composer.json', 'composer.lock', 'vendor/autoload.php', 'vendor/composer/autoload_real.php', 'vendor/composer/installed.json'] as $path) {
            if (! File::isFile($root.'/'.$path)) {
                throw new RuntimeException('A vendor update requires a complete production vendor folder, composer.json and composer.lock. Missing ['.$path.'].');
            }
        }

        $composer = json_decode(File::get($root.'/composer.json'), true);
        $lock = json_decode(File::get($root.'/composer.lock'), true);
        $installed = json_decode(File::get($root.'/vendor/composer/installed.json'), true);
        if (! is_array($composer) || ! is_array($lock) || ! is_array($lock['packages'] ?? null) || ! is_array($installed)) {
            throw new RuntimeException('The dependency bundle contains invalid Composer metadata.');
        }

        $packages = collect($installed['packages'] ?? $installed)->keyBy('name');
        $requirements = [$composer['require'] ?? [], $lock['platform'] ?? []];
        foreach ($lock['packages'] as $package) {
            $name = $package['name'] ?? '';
            $version = $package['version'] ?? '';
            if ($name === '' || $version === '' || data_get($packages->get($name), 'version') !== $version) {
                throw new RuntimeException('The vendor bundle does not match composer.lock for ['.$name.'].');
            }
            if (($package['type'] ?? '') !== 'metapackage' && ! File::isDirectory($root.'/vendor/'.$name)) {
                throw new RuntimeException('The vendor bundle is missing dependency files for ['.$name.'].');
            }
            $requirements[] = $package['require'] ?? [];
        }

        foreach ($requirements as $requirement) {
            foreach ($requirement as $name => $constraint) {
                if ($name === 'php' && ! Semver::satisfies(PHP_VERSION, $constraint)) {
                    throw new RuntimeException('This dependency bundle requires PHP '.$constraint.'. Current PHP is '.PHP_VERSION.'.');
                }
                if (Str::startsWith($name, 'ext-')) {
                    $extension = substr($name, 4);
                    if (! extension_loaded($extension)) {
                        throw new RuntimeException('This dependency bundle requires the PHP extension ['.$extension.'].');
                    }
                    $extensionVersion = phpversion($extension);
                    if ($constraint !== '*' && (! is_string($extensionVersion) || ! Semver::satisfies($extensionVersion, $constraint))) {
                        throw new RuntimeException('This dependency bundle requires PHP extension ['.$extension.'] version '.$constraint.'.');
                    }
                }
            }
        }
    }

    protected function replaceVendor(array $backup): void
    {
        if (! ($backup['vendor'] ?? false)) {
            return;
        }

        $directory = $this->validatedBackupDirectory($backup['directory']);
        $this->vendorUpdates->replace($directory);
    }

    protected function restoreVendor(array $backup): void
    {
        if (! ($backup['vendor'] ?? false)) {
            return;
        }

        $directory = $this->validatedBackupDirectory($backup['directory']);
        $this->vendorUpdates->restore($directory);
    }

    protected function preUpdateBackupFor(SystemUpdate $systemUpdate): ?Backup
    {
        $metadata = is_array($systemUpdate->metadata) ? $systemUpdate->metadata : [];
        $backupId = $metadata['pre_update_backup_id'] ?? null;

        return $backupId ? Backup::find($backupId) : null;
    }

    protected function collectPackageFiles(string $tempDirectory): array
    {
        $filesRoot = $tempDirectory.DIRECTORY_SEPARATOR.'files';

        if (! File::isDirectory($filesRoot)) {
            return [];
        }

        $files = [];

        foreach (File::allFiles($filesRoot) as $file) {
            $relativePath = str_replace('\\', '/', $file->getRelativePathname());

            if ($this->isProtectedPath($relativePath)) {
                continue;
            }

            $files[] = [
                'relative_path' => $relativePath,
                'source' => $file->getRealPath(),
                'destination' => base_path($relativePath),
            ];
        }

        return $files;
    }

    protected function isProtectedPath(string $relativePath): bool
    {
        $normalizedPath = ltrim(str_replace('\\', '/', $relativePath), '/');
        $topLevelPath = Str::lower($normalizedPath);

        if ($normalizedPath === '.env') {
            return true;
        }

        $protectedPrefixes = [
            'bootstrap/cache/',
            'storage/',
            'public/uploads/',
            'public/storage/',
            'node_modules/',
        ];

        foreach ($protectedPrefixes as $prefix) {
            if ($topLevelPath === rtrim($prefix, '/') || Str::startsWith($topLevelPath, $prefix)) {
                return true;
            }
        }

        return false;
    }

    protected function guardArchiveEntries(ZipArchive $zip): void
    {
        for ($index = 0; $index < $zip->numFiles; $index++) {
            $entry = $zip->getNameIndex($index);

            if (! is_string($entry) || $entry === '') {
                throw new RuntimeException('The update package contains an invalid archive entry.');
            }

            $normalized = str_replace('\\', '/', $entry);

            if (Str::startsWith($normalized, ['/', '../']) || str_contains($normalized, '../')) {
                throw new RuntimeException('The update package contains a path traversal attempt.');
            }

            if (preg_match('/^[A-Za-z]:\//', $normalized) === 1) {
                throw new RuntimeException('The update package contains an invalid absolute path.');
            }
        }
    }

    protected function validatedBackupDirectory(string $backupDirectory): string
    {
        $root = realpath(storage_path('app/updates/backups'));
        $directory = realpath($backupDirectory);

        if ($root === false || $directory === false || ! Str::startsWith($directory, $root.DIRECTORY_SEPARATOR)) {
            throw new RuntimeException('The backup path is invalid or no longer exists.');
        }

        return $directory;
    }

    protected function withUpdateLock(callable $operation): array
    {
        return app(UpdateOperationLock::class)->run($operation);
    }

    /** @return array{deleted: int, skipped: int} */
    protected function cleanupOldFileBackups(string $latestDirectory): array
    {
        $result = ['deleted' => 0, 'skipped' => 0];

        try {
            $latest = $this->validatedBackupDirectory($latestDirectory);
            $root = realpath(storage_path('app/updates/backups'));
            foreach (File::directories($root) as $directory) {
                $resolved = realpath($directory);
                if (is_link($directory) || $resolved === false || $resolved === $latest
                    || dirname($resolved) !== $root
                    || preg_match('/\A\d{8}_\d{6}_[a-f0-9-]{36}\z/D', basename($directory)) !== 1) {
                    continue;
                }

                try {
                    if (! is_writable($root) || ! is_writable($resolved) || ! File::deleteDirectory($resolved)) {
                        $result['skipped']++;

                        continue;
                    }

                    $result['deleted']++;
                    SystemUpdate::query()
                        ->whereRaw('REPLACE(backup_path, ?, ?) = ?', ['\\', '/', str_replace('\\', '/', $resolved)])
                        ->update([
                            'backup_path' => null,
                            'backup_status' => 'deleted',
                        ]);
                } catch (Throwable $exception) {
                    $result['skipped']++;
                    Log::warning('Old update backup cleanup was skipped.', ['reason' => $exception->getMessage()]);
                }
            }
        } catch (Throwable $exception) {
            Log::warning('Update backup cleanup could not finish; the new update remains installed.', ['reason' => $exception->getMessage()]);
        }

        return $result;
    }

    protected function enableMaintenanceMode(): void
    {
        $this->runArtisanCommand('down', ['--retry' => 60]);
    }

    protected function disableMaintenanceMode(): void
    {
        try {
            $this->runArtisanCommand('up');
        } catch (Throwable) {
            // Keep the original update exception intact if maintenance cleanup fails.
        }
    }

    protected function cleanupTempDirectory(string $tempDirectory): void
    {
        if (File::isDirectory($tempDirectory)) {
            File::deleteDirectory($tempDirectory);
        }
    }

    protected function cleanupStaleTempDirectories(): void
    {
        $updatesDirectory = storage_path('app/updates');

        if (! File::isDirectory($updatesDirectory)) {
            return;
        }

        $threshold = now()->subHours((int) config('system_updates.stale_temp_hours', 24))->getTimestamp();

        foreach (File::directories($updatesDirectory) as $directory) {
            if (! Str::startsWith(basename($directory), 'temp_')) {
                continue;
            }

            if (File::lastModified($directory) < $threshold) {
                File::deleteDirectory($directory);
            }
        }
    }

    protected function runArtisanCommand(string $command, array $arguments = []): void
    {
        $exitCode = Artisan::call($command, $arguments);

        if ($exitCode !== 0) {
            $output = trim(Artisan::output());

            throw new RuntimeException($output !== '' ? $output : "The [{$command}] command failed during the update.");
        }
    }
}
