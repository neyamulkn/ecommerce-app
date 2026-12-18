<?php

namespace App\Jobs;

use App\Models\Backup;
use App\Services\Backup\BackupManagerService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class CreateBackupJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 7200;

    public bool $failOnTimeout = true;

    public function __construct(
        public int $backupId
    ) {
    }

    public function handle(BackupManagerService $backupManagerService): void
    {
        $backup = Backup::with('creator')->find($this->backupId);

        if (! $backup || $backup->status === 'canceled') {
            return;
        }

        $backupManagerService->runPendingBackup($backup, $backup->creator);
    }
}
