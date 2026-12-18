<?php

namespace App\Listeners\Queue;

use App\Services\Queue\QueueJobMonitorService;
use Illuminate\Queue\Events\JobProcessing;

class LogJobProcessing
{
    public function __construct(private readonly QueueJobMonitorService $monitor) {}

    public function handle(JobProcessing $event): void
    {
        $this->monitor->processing($event);
    }
}
