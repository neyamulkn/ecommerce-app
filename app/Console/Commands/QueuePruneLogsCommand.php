<?php

namespace App\Console\Commands;

use App\Models\QueueGlobalSetting;
use App\Models\QueueJobLog;
use App\Models\QueueWorkerHeartbeat;
use Illuminate\Console\Command;

class QueuePruneLogsCommand extends Command
{
    protected $signature = 'queue:prune-logs {--days=}';

    protected $description = 'Prune old queue activity logs.';

    public function handle(): int
    {
        $days = (int) ($this->option('days') ?: QueueGlobalSetting::current()->job_log_retention_days);
        $deleted = QueueJobLog::query()->where('created_at', '<', now()->subDays(max(1, $days)))->delete();
        $workers = QueueWorkerHeartbeat::query()->where('last_seen_at', '<', now()->subDays(7))->delete();
        $this->info("Deleted {$deleted} queue log records and {$workers} stale worker heartbeats.");

        return self::SUCCESS;
    }
}
