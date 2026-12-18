<?php

namespace App\Console\Commands;

use App\Services\Queue\QueueHealthService;
use Illuminate\Console\Command;

class QueueHealthCheckCommand extends Command
{
    protected $signature = 'queue:health-check';

    protected $description = 'Check queue health for admin monitoring.';

    public function handle(QueueHealthService $service): int
    {
        $dashboard = $service->dashboard();
        $this->info('Queue health: ' . $dashboard['health_status']);

        return $dashboard['health_status'] === 'critical' ? self::FAILURE : self::SUCCESS;
    }
}
