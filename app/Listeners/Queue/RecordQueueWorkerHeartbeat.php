<?php

namespace App\Listeners\Queue;

use App\Services\Queue\QueueWorkerService;
use Illuminate\Queue\Events\Looping;
use Illuminate\Queue\Events\WorkerStopping;
use Throwable;

class RecordQueueWorkerHeartbeat
{
    private static array $lastRecordedAt = [];

    public function __construct(private readonly QueueWorkerService $workers) {}

    public function handle(Looping $event): void
    {
        $queues = array_values(array_filter(array_map(
            static fn (string $queue): string => trim($queue),
            explode(',', (string) $event->queue),
        )));
        $key = $event->connectionName.'|'.implode(',', $queues);
        $now = time();

        if (($now - (self::$lastRecordedAt[$key] ?? 0)) < 60) {
            return;
        }

        try {
            $this->workers->heartbeat(
                connection: $event->connectionName,
                queues: $queues,
            );
            self::$lastRecordedAt[$key] = $now;
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    public function stopping(WorkerStopping $event): void
    {
        try {
            $this->workers->markStopped();
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
