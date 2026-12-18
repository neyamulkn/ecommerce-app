<?php

namespace App\Listeners\Queue;

use App\Services\Queue\QueueJobMonitorService;
use Illuminate\Queue\Events\JobExceptionOccurred;
use Illuminate\Queue\Events\JobFailed;

class LogJobFailed
{
    public function __construct(private readonly QueueJobMonitorService $monitor) {}

    public function handle(JobFailed|JobExceptionOccurred $event): void
    {
        $this->monitor->failed($event);
    }
}
