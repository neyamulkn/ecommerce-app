<?php

namespace App\Listeners\Queue;

use App\Services\Queue\QueueJobMonitorService;
use Illuminate\Queue\Events\JobProcessed;

class LogJobProcessed
{
    public function __construct(private readonly QueueJobMonitorService $monitor) {}

    public function handle(JobProcessed $event): void
    {
        $this->monitor->processed($event);
    }
}
