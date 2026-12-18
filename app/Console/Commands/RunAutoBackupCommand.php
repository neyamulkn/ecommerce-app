<?php

namespace App\Console\Commands;

use App\Models\Backup;
use App\Models\BackupSetting;
use App\Services\Backup\BackupManagerService;
use Illuminate\Console\Command;

class RunAutoBackupCommand extends Command
{
    protected $signature = 'backup:auto-run {--force : Run even when auto backup is disabled}';

    protected $description = 'Run the configured automatic backup.';

    public function handle(BackupManagerService $backupManagerService): int
    {
        $setting = BackupSetting::current();

        if (! $this->option('force') && ! $setting->auto_backup_enabled) {
            $this->info('Automatic backup is disabled.');

            return self::SUCCESS;
        }

        if (! $this->option('force') && ! $this->isDue($setting)) {
            $this->info('Automatic backup is not due.');

            return self::SUCCESS;
        }

        $backup = $backupManagerService->createBackup(
            BackupManagerService::TYPE_DATABASE,
            'Scheduled automatic backup.',
            null,
            null,
            ['disk' => $setting->backup_disk]
        );

        $this->info("Backup #{$backup->id} completed.");

        return self::SUCCESS;
    }

    protected function isDue(BackupSetting $setting): bool
    {
        if (now()->format('H:i') !== substr((string) $setting->auto_backup_time, 0, 5)) {
            return false;
        }

        $lastAutoBackup = Backup::query()
            ->where('note', 'Scheduled automatic backup.')
            ->where('status', 'success')
            ->latest()
            ->first();

        if (! $lastAutoBackup) {
            return true;
        }

        return match ($setting->auto_backup_frequency) {
            'weekly' => $lastAutoBackup->created_at->lt(now()->subWeek()),
            'monthly' => $lastAutoBackup->created_at->lt(now()->subMonth()),
            default => $lastAutoBackup->created_at->lt(now()->subDay()),
        };
    }
}
