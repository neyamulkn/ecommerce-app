<?php

namespace App\Services\Queue;

use App\Models\QueueGlobalSetting;
use App\Models\QueueWorkerHeartbeat;

class QueueWorkerService
{
    public const SCHEDULER_WORKER_PREFIX = 'scheduler@';

    /** One stable name for the worker schedule:run starts every minute, so it is listed once. */
    public static function schedulerWorkerName(): string
    {
        return self::SCHEDULER_WORKER_PREFIX.(gethostname() ?: 'server');
    }

    public function heartbeat(
        ?string $workerName = null,
        ?string $connection = null,
        array $queues = [],
        bool $preserveReportedQueues = false,
    ): QueueWorkerHeartbeat {
        $global = QueueGlobalSetting::current();
        $workerName = $workerName ?: $this->currentWorkerName();
        $worker = QueueWorkerHeartbeat::query()->firstOrNew(['worker_name' => $workerName]);
        $reportedQueues = $queues ?: ($global->priority_order ?: ['high', 'default', 'bulk', 'low']);

        if ($preserveReportedQueues && $worker->exists) {
            $reportedQueues = array_values(array_unique([
                ...($worker->queues ?? []),
                ...$reportedQueues,
            ]));
        }

        $worker->fill([
            'server_name' => gethostname() ?: null,
            'queue_connection' => $connection ?: $global->default_connection,
            'queues' => $reportedQueues,
            'last_seen_at' => now(),
            'status' => 'online',
            'memory_usage' => memory_get_usage(true),
            'php_version' => PHP_VERSION,
            'app_version' => config('app.version'),
        ])->save();

        return $worker;
    }

    public function markStopped(): void
    {
        $workerName = $this->currentWorkerName();

        // The scheduler worker stops by design each minute; it counts as online while its heartbeat is recent.
        if (str_starts_with($workerName, self::SCHEDULER_WORKER_PREFIX)) {
            return;
        }

        QueueWorkerHeartbeat::query()
            ->where('worker_name', $workerName)
            ->update(['status' => 'offline']);
    }

    protected function currentWorkerName(): string
    {
        return config('queue.worker_name') ?: gethostname().':'.getmypid();
    }

    public function workers(): array
    {
        return QueueWorkerHeartbeat::query()
            ->latest('last_seen_at')
            ->paginate(20)
            ->through(function (QueueWorkerHeartbeat $worker): array {
                $online = $worker->status === 'online'
                    && $worker->last_seen_at
                    && $worker->last_seen_at->greaterThanOrEqualTo(now()->subMinutes(5));

                return [
                    'id' => $worker->id,
                    'worker_name' => $worker->worker_name,
                    'server_name' => $worker->server_name,
                    'queue_connection' => $worker->queue_connection,
                    'queues' => $worker->queues,
                    'last_seen_at' => $worker->last_seen_at,
                    'status' => $online ? 'online' : 'offline',
                    'memory_usage' => $worker->memory_usage,
                    'php_version' => $worker->php_version,
                    'suggested_action' => match (true) {
                        $online => null,
                        str_starts_with($worker->worker_name, self::SCHEDULER_WORKER_PREFIX) => 'Check that the Scheduler cron runs every minute.',
                        default => 'Restart the configured queue worker or check Supervisor/systemd.',
                    },
                ];
            })
            ->toArray();
    }
}
