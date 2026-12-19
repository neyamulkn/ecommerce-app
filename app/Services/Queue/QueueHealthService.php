<?php

namespace App\Services\Queue;

use App\Models\QueueGlobalSetting;
use App\Models\QueueJobLog;
use App\Models\QueueWorkerHeartbeat;
use App\Support\TimezoneDateTime;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use Throwable;

class QueueHealthService
{
    public function __construct(private readonly QueueFallbackService $fallback) {}

    public function dashboard(): array
    {
        $global = QueueGlobalSetting::current();
        $connection = (string) config('queue.default', 'database');
        $failedTotal = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;
        $failedToday = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->whereBetween('failed_at', [TimezoneDateTime::startOfDay(), TimezoneDateTime::endOfDay()])->count() : 0;
        $queueStats = $this->queueStats($connection, $global->priority_order ?: [$global->default_queue]);
        $onlineWorkers = QueueWorkerHeartbeat::query()->where('status', 'online')->where('last_seen_at', '>=', now()->subMinutes(5))->count();
        $lastHeartbeat = QueueWorkerHeartbeat::query()->latest('last_seen_at')->first();
        $schedulerHeartbeat = Cache::get('queue_manager.scheduler_heartbeat');
        $connectionStatus = $this->connectionStatus($connection);
        $health = $this->healthStatus(
            $connection,
            $global->async_enabled,
            $global->maintenance_mode,
            $connectionStatus['status'],
            $failedTotal,
            $queueStats['pending_jobs'],
            $onlineWorkers,
        );

        return [
            'global' => $global,
            'failed_jobs' => $failedTotal,
            'failed_jobs_today' => $failedToday,
            'pending_jobs' => $queueStats['pending_jobs'],
            'reserved_jobs' => $queueStats['reserved_jobs'],
            'delayed_jobs' => $queueStats['delayed_jobs'],
            'online_workers' => $onlineWorkers,
            'last_worker_heartbeat' => $lastHeartbeat?->last_seen_at,
            'health_status' => $health['status'],
            'health_message' => $health['message'],
            'worker_required' => ! $global->maintenance_mode && $connection !== 'sync' && $global->async_enabled,
            'messages' => [
                'sent_by' => $this->fallback->workerOnline(QueueFallbackService::QUEUE) ? 'worker' : 'website',
                'waiting' => $this->fallback->waiting(),
            ],
            'scheduler_status' => $schedulerHeartbeat ? 'online' : 'unknown',
            'last_scheduler_heartbeat' => $schedulerHeartbeat,
            'scheduler_mode' => Cache::get('queue_manager.scheduler_mode'),
            'connection_status' => $connectionStatus,
            'recent_logs' => QueueJobLog::query()->latest()->limit(10)->get(),
            'recent_failed_jobs' => $this->recentFailedJobs(),
        ];
    }

    public function databaseQueueStats(): array
    {
        if (! Schema::hasTable('jobs')) {
            return ['pending_jobs' => 0, 'reserved_jobs' => 0, 'delayed_jobs' => 0];
        }

        return [
            'pending_jobs' => DB::table('jobs')->whereNull('reserved_at')->count(),
            'reserved_jobs' => DB::table('jobs')->whereNotNull('reserved_at')->count(),
            'delayed_jobs' => DB::table('jobs')->where('available_at', '>', now()->timestamp)->count(),
        ];
    }

    public function queueStats(string $connection, array $queues): array
    {
        if ($connection === 'database') {
            return $this->databaseQueueStats();
        }

        if ($connection === 'sync') {
            return ['pending_jobs' => 0, 'reserved_jobs' => 0, 'delayed_jobs' => 0];
        }

        try {
            $pending = collect($queues)
                ->filter()
                ->unique()
                ->sum(fn (string $queue): int => Queue::connection($connection)->size($queue));

            return ['pending_jobs' => $pending, 'reserved_jobs' => 0, 'delayed_jobs' => 0];
        } catch (Throwable) {
            return ['pending_jobs' => 0, 'reserved_jobs' => 0, 'delayed_jobs' => 0];
        }
    }

    protected function healthStatus(string $connection, bool $asyncEnabled, bool $maintenanceMode, string $connectionStatus, int $failedTotal, int $pendingJobs, int $onlineWorkers): array
    {
        if ($maintenanceMode) {
            return ['status' => 'warning', 'message' => 'Queue maintenance mode is active. Transactional work uses safe synchronous fallback; bulk work is blocked.'];
        }

        if (! in_array($connectionStatus, ['ok', 'configured'], true)) {
            return ['status' => 'critical', 'message' => 'The selected queue connection is not ready.'];
        }

        if ($connection === 'sync' || ! $asyncEnabled) {
            return $failedTotal >= 5
                ? ['status' => 'warning', 'message' => 'Sync mode is operational, but failed jobs need attention.']
                : ['status' => 'healthy', 'message' => 'Sync mode is active; no worker is required.'];
        }

        if ($onlineWorkers === 0 && $pendingJobs > 0) {
            return ['status' => 'critical', 'message' => 'Jobs are waiting but no active worker heartbeat is available. Emails still go out; imports, backups and campaigns wait for the cron job.'];
        }

        if ($failedTotal >= 25 || $pendingJobs >= 1000) {
            return ['status' => 'critical', 'message' => 'The queue backlog or failed-job count is critically high.'];
        }

        if ($onlineWorkers === 0) {
            return ['status' => 'warning', 'message' => 'No worker heartbeat is available. Start or verify the queue worker before bulk processing.'];
        }

        if ($failedTotal >= 5 || $pendingJobs >= 100) {
            return ['status' => 'warning', 'message' => 'The queue is working, but the backlog or failed-job count needs attention.'];
        }

        return ['status' => 'healthy', 'message' => 'The queue connection and workers are operational.'];
    }

    protected function connectionStatus(string $connection): array
    {
        try {
            if ($connection === 'database') {
                return ['status' => Schema::hasTable('jobs') ? 'ok' : 'missing_table', 'message' => 'Database queue table check completed.'];
            }

            if ($connection === 'redis') {
                app('redis')->connection()->ping();

                return ['status' => 'ok', 'message' => 'Redis responded successfully.'];
            }

            if ($connection === 'sqs') {
                return ['status' => config('queue.connections.sqs.key') ? 'configured' : 'missing_config', 'message' => 'SQS configuration was checked without exposing credentials.'];
            }

            return ['status' => 'ok', 'message' => 'Sync queue does not require a worker.'];
        } catch (Throwable) {
            return [
                'status' => 'error',
                'message' => $connection === 'redis'
                    ? 'Redis did not respond. Ask the server administrator to verify the shared Redis environment configuration.'
                    : 'The selected queue connection could not be reached.',
            ];
        }
    }

    protected function recentFailedJobs(): array
    {
        if (! Schema::hasTable('failed_jobs')) {
            return [];
        }

        return DB::table('failed_jobs')->latest('failed_at')->limit(10)->get()->map(fn ($job) => [
            'id' => $job->id,
            'uuid' => $job->uuid,
            'connection' => $job->connection,
            'queue' => $job->queue,
            'exception' => str($job->exception)->limit(240)->toString(),
            'failed_at' => $job->failed_at,
        ])->all();
    }
}
