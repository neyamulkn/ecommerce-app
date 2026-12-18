<?php

namespace App\Services\Backup;

use App\Exceptions\BackupCancelledException;
use App\Models\Backup;
use App\Models\BackupSetting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class BackupManagerService
{
    public const TYPE_DATABASE = 'database';

    public const TYPE_FILES = 'files';

    public const TYPE_FULL = 'full';

    public const SYNC_DATABASE_LIMIT_BYTES = 10 * 1024 * 1024;

    protected const LOCK_NAME = 'backup-manager:running';

    public function __construct(
        protected BackupLogService $backupLogService
    ) {}

    public function dashboard(): array
    {
        $stats = Backup::query()
            ->selectRaw('COUNT(*) as total_backups')
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'success' THEN size ELSE 0 END), 0) as total_storage_size")
            ->first();
        $lastBackup = Backup::query()->latest()->first(['id', 'status', 'created_at']);
        $failedBackup = Backup::query()
            ->where('status', 'failed')
            ->latest()
            ->first(['id', 'name', 'error_message', 'created_at']);
        $setting = BackupSetting::current();

        return [
            'total_backups' => (int) ($stats->total_backups ?? 0),
            'total_storage_size' => (int) ($stats->total_storage_size ?? 0),
            'last_backup_at' => $lastBackup?->created_at,
            'last_backup_status' => $lastBackup?->status,
            'auto_backup_enabled' => $setting->auto_backup_enabled,
            'storage_provider' => $setting->backup_disk,
            'failed_backup_alert' => $failedBackup ? [
                'id' => $failedBackup->id,
                'name' => $failedBackup->name,
                'message' => $failedBackup->error_message,
                'created_at' => $failedBackup->created_at,
            ] : null,
        ];
    }

    public function createBackup(string $type, ?string $note = null, ?User $user = null, ?Request $request = null, array $options = []): Backup
    {
        @set_time_limit(0);

        $this->validateType($type);

        $this->releaseStaleLockIfIdle();

        $lock = Cache::lock(self::LOCK_NAME, 7200);

        if (! $lock->get()) {
            throw new RuntimeException('Another backup is already running.');
        }

        $setting = BackupSetting::current();
        $disk = $this->resolveDisk($options, $setting);
        $backup = $this->makeBackupRecord($type, $disk, $note, $user, $options);

        $this->backupLogService->record($backup, 'created', 'Backup record created.', $user, $request);

        try {
            return $this->processBackup($backup, $setting, $user, $request, ! ($options['skip_retention'] ?? false));
        } catch (BackupCancelledException $exception) {
            $this->markBackupCanceled($backup, $user, $request);

            return $backup->refresh();
        } catch (Throwable $exception) {
            $this->markBackupFailed($backup, $exception, $user, $request);
            throw $exception;
        } finally {
            optional($lock)->release();
        }
    }

    public function createPendingBackup(string $type, ?string $note = null, ?User $user = null, ?Request $request = null, array $options = []): Backup
    {
        $this->validateType($type);
        $this->releaseStaleLockIfIdle();

        if ($this->hasActiveBackup()) {
            throw new RuntimeException('Another backup is already running.');
        }

        $setting = BackupSetting::current();
        $disk = $this->resolveDisk($options, $setting);
        $backup = $this->makeBackupRecord($type, $disk, $note, $user, $options);

        $this->backupLogService->record($backup, 'created', 'Backup queued.', $user, $request);

        return $backup;
    }

    public function shouldQueueBackup(string $type): bool
    {
        $this->validateType($type);

        return $this->estimatedDatabaseSize() > self::SYNC_DATABASE_LIMIT_BYTES;
    }

    public function shouldProcessInline(string $type): bool
    {
        return ! $this->shouldQueueBackup($type) || ! $this->hasUsableAsyncQueue();
    }

    public function hasUsableAsyncQueue(): bool
    {
        $connectionName = trim((string) config('queue.default', 'sync'));

        if ($connectionName === '' || in_array($connectionName, ['sync', 'null'], true)) {
            return false;
        }

        $connection = config("queue.connections.{$connectionName}");

        if (! is_array($connection)) {
            return false;
        }

        $driver = (string) ($connection['driver'] ?? $connectionName);

        if (in_array($driver, ['sync', 'null'], true)) {
            return false;
        }

        if ($driver === 'database') {
            return Schema::hasTable((string) ($connection['table'] ?? 'jobs'));
        }

        return true;
    }

    public function runPendingBackup(Backup $backup, ?User $user = null): Backup
    {
        if ($backup->status !== 'pending') {
            throw new RuntimeException('Only a pending backup can be processed.');
        }

        $lock = Cache::lock(self::LOCK_NAME, 7200);

        if (! $lock->get()) {
            throw new RuntimeException('Another backup is already running.');
        }

        try {
            return $this->processBackup($backup, BackupSetting::current(), $user);
        } catch (BackupCancelledException $exception) {
            $this->markBackupCanceled($backup, $user);

            return $backup->refresh();
        } catch (Throwable $exception) {
            $this->markBackupFailed($backup, $exception, $user);
            throw $exception;
        } finally {
            optional($lock)->release();
        }
    }

    public function createBeforeUpdate(?User $user = null, ?Request $request = null): ?Backup
    {
        $setting = BackupSetting::current();

        if (! $setting->backup_before_update) {
            return null;
        }

        $backup = $this->createBackup(self::TYPE_DATABASE, 'Automatic database safety backup before system update.', $user, $request, [
            'disk' => $setting->backup_disk,
            'name' => 'update-safety-'.now()->format('Ymd-His'),
        ]);
        if ($backup->status !== 'success') {
            throw new RuntimeException('The update safety backup did not complete. The update has been stopped.');
        }

        return $backup;
    }

    public function deleteBackup(Backup $backup, ?User $user = null, ?Request $request = null): void
    {
        if (in_array($backup->status, ['pending', 'running'], true)) {
            throw new RuntimeException('A running backup cannot be deleted.');
        }

        if ($backup->path) {
            Storage::disk($backup->disk)->delete($backup->path);
        }

        $this->backupLogService->record($backup, 'deleted', 'Backup file and record deleted.', $user, $request);
        $backup->delete();
    }

    public function cancelBackup(Backup $backup, ?User $user = null, ?Request $request = null): Backup
    {
        if (! in_array($backup->status, ['pending', 'running'], true)) {
            throw new RuntimeException('Only pending or running backups can be canceled.');
        }

        $this->markBackupCanceled($backup, $user, $request);

        return $backup->refresh();
    }

    public function absolutePath(Backup $backup): string
    {
        if (! $backup->path || $backup->status !== 'success') {
            throw new RuntimeException('Backup file is not available.');
        }

        if ($backup->disk !== 'local') {
            throw new RuntimeException('Only local backup downloads are supported by this secure download endpoint.');
        }

        $path = Storage::disk($backup->disk)->path($backup->path);
        $root = realpath(storage_path('app/private'));
        $realPath = realpath($path);

        if ($root === false || $realPath === false || ! Str::startsWith($realPath, $root)) {
            throw new RuntimeException('Backup path is invalid.');
        }

        return $realPath;
    }

    public function deleteOldBackups(int $limit, string $disk): void
    {
        if ($limit < 1) {
            return;
        }

        Backup::query()
            ->where('disk', $disk)
            ->where('status', 'success')
            ->where('type', self::TYPE_DATABASE)
            ->latest()
            ->skip($limit)
            ->take(100)
            ->get()
            ->each(function (Backup $backup): void {
                if ($backup->path) {
                    Storage::disk($backup->disk)->delete($backup->path);
                }

                $backup->delete();
            });
    }

    protected function createDatabaseBackupFile(Backup $backup, string $disk): array
    {
        $relativePath = $this->relativeBackupPath($backup, 'sql');
        $this->ensureBackupNotCanceled($backup);
        $this->updateProgress($backup, 20, 'Backing up database');
        $sql = $this->databaseDumpSql($backup);

        $this->ensureBackupNotCanceled($backup);
        $this->updateProgress($backup, 75, 'Saving database backup');
        if (! Storage::disk($disk)->put($relativePath, $sql)) {
            throw new RuntimeException('The database backup could not be saved.');
        }
        $this->ensureBackupNotCanceled($backup);
        $this->updateProgress($backup, 95, 'Finalizing backup');

        return [
            'path' => $relativePath,
            'size' => Storage::disk($disk)->size($relativePath),
            'sha256' => hash('sha256', $sql),
        ];
    }

    protected function processBackup(Backup $backup, BackupSetting $setting, ?User $user = null, ?Request $request = null, bool $applyRetention = true): Backup
    {
        $this->validateType($backup->type);
        $this->ensureBackupNotCanceled($backup);

        $backup->update([
            'status' => 'running',
            'error_message' => null,
            'cancel_requested' => false,
            'progress_percent' => max(5, (int) $backup->progress_percent),
            'current_step' => 'Starting backup',
            'started_at' => now(),
            'finished_at' => null,
            'restore_metadata' => app(BackupCompatibilityService::class)->snapshot(true),
        ]);

        $this->backupLogService->record($backup, 'running', 'Backup started.', $user, $request);

        $result = $this->createDatabaseBackupFile($backup, $backup->disk);

        $this->ensureBackupNotCanceled($backup);

        $backup->update([
            'path' => $result['path'],
            'size' => $result['size'],
            'status' => 'success',
            'progress_percent' => 100,
            'current_step' => 'Completed',
            'finished_at' => now(),
            'restore_metadata' => array_merge($backup->restore_metadata ?? [], ['sha256' => $result['sha256']]),
        ]);

        $this->backupLogService->record($backup, 'created', 'Backup completed successfully.', $user, $request, [
            'path' => $result['path'],
            'size' => $result['size'],
        ]);

        if ($applyRetention && $setting->auto_delete_old_backups) {
            $this->deleteOldBackups((int) $setting->retention_limit, $backup->disk);
        }

        return $backup->refresh();
    }

    protected function markBackupFailed(Backup $backup, Throwable $exception, ?User $user = null, ?Request $request = null): void
    {
        $backup->update([
            'status' => 'failed',
            'error_message' => $exception->getMessage(),
            'current_step' => 'Failed',
            'finished_at' => now(),
        ]);

        $this->backupLogService->record($backup, 'failed', $exception->getMessage(), $user, $request);
    }

    protected function markBackupCanceled(Backup $backup, ?User $user = null, ?Request $request = null): void
    {
        $wasCanceled = $backup->status === 'canceled';

        if ($backup->path) {
            Storage::disk($backup->disk)->delete($backup->path);
        }

        $backup->update([
            'status' => 'canceled',
            'cancel_requested' => false,
            'current_step' => 'Canceled',
            'finished_at' => now(),
            'canceled_at' => now(),
        ]);

        if (! $wasCanceled) {
            $this->backupLogService->record($backup, 'canceled', 'Backup canceled.', $user, $request);
        }
    }

    protected function makeBackupRecord(string $type, string $disk, ?string $note, ?User $user, array $options): Backup
    {
        return Backup::create([
            'name' => $this->makeBackupName($type, $options['name'] ?? null),
            'type' => $type,
            'disk' => $disk,
            'status' => 'pending',
            'cancel_requested' => false,
            'progress_percent' => 0,
            'current_step' => 'Queued',
            'processed_files' => 0,
            'total_files' => 0,
            'note' => $note,
            'created_by' => $user?->id,
        ]);
    }

    protected function resolveDisk(array $options, BackupSetting $setting): string
    {
        $disk = (string) ($options['disk'] ?? $setting->backup_disk ?? 'local');

        $this->ensureConfiguredDisk($disk);

        return $disk;
    }

    protected function validateType(string $type): void
    {
        if ($type !== self::TYPE_DATABASE) {
            throw new RuntimeException('Only database backups can be created. Use hosting/cPanel backups for files.');
        }
    }

    protected function releaseStaleLockIfIdle(): void
    {
        $this->markStaleCancelRequestsAsCanceled();

        if (! $this->hasActiveBackup()) {
            Cache::lock(self::LOCK_NAME)->forceRelease();
        }
    }

    protected function hasActiveBackup(): bool
    {
        return Backup::query()
            ->whereIn('status', ['pending', 'running'])
            ->exists();
    }

    protected function markStaleCancelRequestsAsCanceled(): void
    {
        Backup::query()
            ->where('status', 'running')
            ->where('cancel_requested', true)
            ->get()
            ->each(function (Backup $backup): void {
                $this->markBackupCanceled($backup);
            });
    }

    protected function updateProgress(
        Backup $backup,
        int $percent,
        string $step,
        ?int $processedFiles = null,
        ?int $totalFiles = null
    ): void {
        $backup->refresh();

        if ($backup->status === 'canceled') {
            throw new BackupCancelledException('Backup canceled by admin.');
        }

        $payload = [
            'progress_percent' => max(0, min(100, $percent)),
            'current_step' => $step,
        ];

        if ($processedFiles !== null) {
            $payload['processed_files'] = $processedFiles;
        }

        if ($totalFiles !== null) {
            $payload['total_files'] = $totalFiles;
        }

        $backup->forceFill($payload)->save();
    }

    protected function ensureBackupNotCanceled(Backup $backup): void
    {
        $backup->refresh();

        if ($backup->cancel_requested || $backup->status === 'canceled') {
            throw new BackupCancelledException('Backup canceled by admin.');
        }
    }

    protected function databaseDumpSql(?Backup $backup = null): string
    {
        $connection = DB::connection();
        $driver = $connection->getDriverName();

        if (! in_array($driver, ['mysql', 'sqlite'], true)) {
            throw new RuntimeException("Database backup is not supported for the [{$driver}] driver.");
        }

        if ($driver === 'sqlite') {
            return $this->sqliteDumpSql($backup);
        }

        return $this->mysqlDumpSql($backup);
    }

    protected function estimatedDatabaseSize(): int
    {
        $connection = DB::connection();
        $driver = $connection->getDriverName();

        try {
            if ($driver === 'sqlite') {
                $database = DB::getDatabaseName();

                return is_file($database) ? (int) filesize($database) : 0;
            }

            if ($driver === 'mysql') {
                $database = DB::getDatabaseName();
                $row = DB::selectOne(
                    'SELECT COALESCE(SUM(data_length + index_length), 0) AS size FROM information_schema.tables WHERE table_schema = ?',
                    [$database]
                );

                return (int) ($row->size ?? 0);
            }
        } catch (Throwable) {
            return self::SYNC_DATABASE_LIMIT_BYTES + 1;
        }

        return self::SYNC_DATABASE_LIMIT_BYTES + 1;
    }

    protected function mysqlDumpSql(?Backup $backup = null): string
    {
        $database = DB::getDatabaseName();
        $tables = collect(DB::select('SHOW FULL TABLES'))
            ->map(function (object $row): array {
                $values = array_values((array) $row);

                return [
                    'name' => (string) ($values[0] ?? ''),
                    'type' => strtoupper((string) ($values[1] ?? 'BASE TABLE')),
                ];
            })
            ->filter(fn (array $table) => $table['name'] !== '' && $table['type'] === 'BASE TABLE')
            ->values();

        $sql = '-- GoFly backup generated at '.now()->toDateTimeString()."\n";
        $sql .= "SET FOREIGN_KEY_CHECKS=0;\n\n";

        foreach ($tables as $table) {
            if ($backup) {
                $this->ensureBackupNotCanceled($backup);
            }

            $tableName = $table['name'];
            $create = DB::selectOne('SHOW CREATE TABLE `'.str_replace('`', '``', $tableName).'`');
            $createSql = (array) $create;
            $sql .= "DROP TABLE IF EXISTS `{$tableName}`;\n";
            $sql .= ($createSql['Create Table'] ?? array_values($createSql)[1] ?? '').";\n\n";

            DB::table($tableName)->orderByRaw('1')->chunk(500, function ($rows) use (&$sql, $tableName, $backup): void {
                if ($backup) {
                    $this->ensureBackupNotCanceled($backup);
                }

                foreach ($rows as $row) {
                    $data = (array) $row;
                    $columns = collect(array_keys($data))->map(fn (string $column) => '`'.str_replace('`', '``', $column).'`')->implode(', ');
                    $values = collect(array_values($data))->map(fn ($value) => $this->sqlValue($value))->implode(', ');
                    $sql .= "INSERT INTO `{$tableName}` ({$columns}) VALUES ({$values});\n";
                }
            });

            $sql .= "\n";
        }

        return $sql."SET FOREIGN_KEY_CHECKS=1;\n";
    }

    protected function sqliteDumpSql(?Backup $backup = null): string
    {
        $tables = collect(DB::select("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"))
            ->pluck('name')
            ->values();

        $sql = "PRAGMA foreign_keys=OFF;\nBEGIN TRANSACTION;\n\n";

        foreach ($tables as $tableName) {
            if ($backup) {
                $this->ensureBackupNotCanceled($backup);
            }

            $create = DB::selectOne("SELECT sql FROM sqlite_master WHERE type='table' AND name = ?", [$tableName]);
            $sql .= 'DROP TABLE IF EXISTS "'.str_replace('"', '""', $tableName)."\";\n";
            $sql .= ($create->sql ?? '').";\n\n";

            DB::table($tableName)->orderByRaw('1')->chunk(500, function ($rows) use (&$sql, $tableName, $backup): void {
                if ($backup) {
                    $this->ensureBackupNotCanceled($backup);
                }

                foreach ($rows as $row) {
                    $data = (array) $row;
                    $columns = collect(array_keys($data))->map(fn (string $column) => '"'.str_replace('"', '""', $column).'"')->implode(', ');
                    $values = collect(array_values($data))->map(fn ($value) => $this->sqlValue($value))->implode(', ');
                    $sql .= 'INSERT INTO "'.str_replace('"', '""', $tableName)."\" ({$columns}) VALUES ({$values});\n";
                }
            });

            $sql .= "\n";
        }

        return $sql."COMMIT;\nPRAGMA foreign_keys=ON;\n";
    }

    protected function sqlValue(mixed $value): string
    {
        if ($value === null) {
            return 'NULL';
        }

        if (is_bool($value)) {
            return $value ? '1' : '0';
        }

        if (is_int($value) || is_float($value)) {
            return (string) $value;
        }

        return DB::getPdo()->quote((string) $value);
    }

    protected function relativeBackupPath(Backup $backup, string $extension): string
    {
        $safeName = Str::slug($backup->name) ?: 'backup';

        return 'backups/'.now()->format('Y/m/d').'/'.$safeName.'-'.$backup->id.'.'.$extension;
    }

    protected function ensureConfiguredDisk(string $disk): void
    {
        if (! array_key_exists($disk, config('filesystems.disks', []))) {
            throw new RuntimeException("Backup disk [{$disk}] is not configured.");
        }
    }

    protected function makeBackupName(string $type, ?string $name = null): string
    {
        $name = trim((string) $name);

        return $name !== '' ? Str::limit($name, 120, '') : $type.'-backup-'.now()->format('Ymd-His');
    }
}
