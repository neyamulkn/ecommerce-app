<?php

namespace App\Services\Backup;

use App\Models\Backup;
use App\Models\User;
use App\Services\UpdateOperationLock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

class BackupRestoreService
{
    public function __construct(
        protected BackupManagerService $backupManagerService,
        protected BackupLogService $backupLogService
    ) {}

    public function restoreDatabase(Backup $backup, ?User $user = null, ?Request $request = null): Backup
    {
        return app(UpdateOperationLock::class)->run(fn (): Backup => $this->restore($backup, $user, $request));
    }

    public function restoreForSystemRollback(Backup $backup): Backup
    {
        return $this->restore($backup, null, null, true);
    }

    protected function restore(Backup $backup, ?User $user, ?Request $request, bool $systemRollback = false): Backup
    {
        if ($backup->type !== BackupManagerService::TYPE_DATABASE) {
            throw new RuntimeException('Only database backups can be restored. Legacy archives are download-only.');
        }

        if ($backup->status !== 'success') {
            throw new RuntimeException('Only a successful backup can be restored.');
        }

        if (! $systemRollback && ($issue = app(BackupCompatibilityService::class)->restoreIssue($backup, true)) !== null) {
            throw new RuntimeException($issue);
        }

        $sql = $this->readDatabaseSql($backup);

        $this->backupLogService->record($backup, 'restore_started', 'Database restore requested.', $user, $request);

        $safetyBackup = $this->backupManagerService->createBackup(
            BackupManagerService::TYPE_DATABASE,
            "Automatic safety backup before restoring backup #{$backup->id}.",
            $user,
            $request,
            ['name' => 'pre-restore-safety-'.now()->format('Ymd-His'), 'skip_retention' => true]
        );
        if ($safetyBackup->status !== 'success') {
            throw new RuntimeException('The safety backup did not complete. No database data was restored.');
        }
        $safetySql = $this->readDatabaseSql($safetyBackup);
        $restoreBackupSnapshot = $this->backupHistorySnapshot($backup->refresh());
        $safetyBackupSnapshot = $this->backupHistorySnapshot($safetyBackup->refresh());

        $maintenanceEnabled = false;
        $safeToResume = false;
        $restoreStarted = false;

        try {
            if (! $systemRollback) {
                $this->enableMaintenanceMode();
                $maintenanceEnabled = true;
            }

            $restoreStarted = true;
            $this->runSqlScript($sql);
            $this->restoreBackupHistoryRecords($restoreBackupSnapshot, $safetyBackupSnapshot);
            $this->clearRestoredCache();
            $safeToResume = true;

            $this->backupLogService->record($backup, 'restored', 'Database backup restored successfully.', $user, $request, [
                'safety_backup_id' => $safetyBackup->id,
            ]);

            return $safetyBackup;
        } catch (Throwable $exception) {
            if (! $restoreStarted) {
                throw $exception;
            }

            try {
                $pdo = DB::connection()->getPdo();
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                $this->runSqlScript($safetySql);
                $this->restoreBackupHistoryRecords($restoreBackupSnapshot, $safetyBackupSnapshot);
                $this->clearRestoredCache();
                $safeToResume = true;
                $this->backupLogService->record($backup, 'failed', 'Restore failed; the previous database was recovered from the safety backup.', $user, $request, [
                    'safety_backup_id' => $safetyBackup->id,
                ]);
            } catch (Throwable $recoveryException) {
                $safeToResume = false;
                Log::error('Database restore and safety recovery failed.', ['backup_id' => $backup->id, 'safety_backup_id' => $safetyBackup->id, 'reason' => $recoveryException->getMessage()]);
                throw new RuntimeException('Database recovery could not finish. Maintenance mode remains enabled. Contact support with safety backup #'.$safetyBackup->id.'.', 0, $exception);
            }

            throw new RuntimeException('Restore failed. Your previous database was recovered from the safety backup.', 0, $exception);
        } finally {
            if ($maintenanceEnabled && $safeToResume) {
                $this->disableMaintenanceMode();
            }
        }
    }

    protected function backupHistorySnapshot(Backup $backup): array
    {
        $attributes = $backup->getAttributes();

        $attributes['status'] = 'success';
        $attributes['cancel_requested'] = false;
        $attributes['progress_percent'] = 100;
        $attributes['current_step'] = 'Completed';
        $attributes['finished_at'] = $attributes['finished_at'] ?? now();
        $attributes['updated_at'] = now();

        return $attributes;
    }

    protected function restoreBackupHistoryRecords(array ...$snapshots): void
    {
        if (! Schema::hasTable('backups')) {
            return;
        }

        $columns = Schema::getColumnListing('backups');

        foreach ($snapshots as $snapshot) {
            $id = $snapshot['id'] ?? null;

            if (! $id) {
                continue;
            }

            $snapshot = array_intersect_key($snapshot, array_flip($columns));
            unset($snapshot['id']);

            DB::table('backups')->updateOrInsert(['id' => $id], $snapshot);
        }
    }

    protected function readDatabaseSql(Backup $backup): string
    {
        if (! $backup->path || $backup->status !== 'success') {
            throw new RuntimeException('Backup file is not available.');
        }

        if (! Storage::disk($backup->disk)->exists($backup->path)) {
            throw new RuntimeException('Database backup file could not be found.');
        }
        $sql = (string) Storage::disk($backup->disk)->get($backup->path);
        $hash = $backup->restore_metadata['sha256'] ?? null;
        if (! is_string($hash) || ! hash_equals($hash, hash('sha256', $sql))) {
            throw new RuntimeException('The database backup failed its integrity check. No data was restored.');
        }

        return $sql;
    }

    protected function runSqlScript(string $sql): void
    {
        foreach ($this->splitSqlStatements($sql) as $statement) {
            if (trim($statement) === '') {
                continue;
            }

            DB::unprepared($statement);
        }
    }

    protected function splitSqlStatements(string $sql): array
    {
        $statements = [];
        $buffer = '';
        $quote = null;
        $length = strlen($sql);

        for ($index = 0; $index < $length; $index++) {
            $char = $sql[$index];
            $next = $sql[$index + 1] ?? '';

            if ($quote === null && $char === '-' && $next === '-') {
                while ($index < $length && ! in_array($sql[$index], ["\n", "\r"], true)) {
                    $index++;
                }

                continue;
            }

            if ($quote === null && $char === '/' && $next === '*') {
                $index += 2;

                while ($index < $length && ! ($sql[$index] === '*' && ($sql[$index + 1] ?? '') === '/')) {
                    $index++;
                }

                $index++;

                continue;
            }

            if (($char === "'" || $char === '"') && ($index === 0 || $sql[$index - 1] !== '\\')) {
                $quote = $quote === $char ? null : ($quote ?? $char);
            }

            if ($char === ';' && $quote === null) {
                $statements[] = $buffer;
                $buffer = '';

                continue;
            }

            $buffer .= $char;
        }

        if (trim($buffer) !== '') {
            $statements[] = $buffer;
        }

        return $statements;
    }

    protected function enableMaintenanceMode(): void
    {
        if (Artisan::call('down', ['--retry' => 60]) !== 0) {
            throw new RuntimeException('Maintenance mode could not be enabled. No database data was restored.');
        }
    }

    protected function clearRestoredCache(): void
    {
        try {
            if (Artisan::call('cache:clear') !== 0) {
                throw new RuntimeException('Cache clear command failed.');
            }
        } catch (Throwable $exception) {
            Log::warning('Database recovered, but cached data could not be cleared.', ['reason' => $exception->getMessage()]);
        }
    }

    protected function disableMaintenanceMode(): void
    {
        try {
            Artisan::call('up');
        } catch (Throwable) {
        }
    }
}
