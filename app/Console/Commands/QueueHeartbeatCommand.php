<?php

namespace App\Console\Commands;

use App\Services\Queue\QueueWorkerService;
use Illuminate\Console\Command;

class QueueHeartbeatCommand extends Command
{
    protected $signature = 'queue:heartbeat {--worker=} {--connection=} {--queues=high,default,bulk,low}';

    protected $description = 'Record a queue worker heartbeat for admin monitoring.';

    public function handle(QueueWorkerService $service): int
    {
        $heartbeat = $service->heartbeat(
            $this->option('worker') ?: null,
            $this->option('connection') ?: null,
            array_values(array_filter(array_map('trim', explode(',', (string) $this->option('queues')))))
        );

        $this->info("Heartbeat recorded for {$heartbeat->worker_name}.");

        return self::SUCCESS;
    }
}
