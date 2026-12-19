<?php

namespace App\Services\Queue;

use App\Jobs\TestQueueJob;
use App\Models\QueueJobLog;
use Illuminate\Contracts\Queue\Job;
use Illuminate\Queue\Events\JobExceptionOccurred;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Queue\Events\JobProcessed;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Queue\Jobs\SyncJob;

class QueueJobMonitorService
{
    public function __construct(
        private readonly QueueSettingsService $settings,
        private readonly QueueWorkerService $workers,
    ) {}

    public function processing(JobProcessing $event): void
    {
        $this->heartbeat($event->connectionName, $event->job);

        if ($event->job->resolveName() === TestQueueJob::class) {
            return;
        }

        QueueJobLog::query()->updateOrCreate(
            ['job_uuid' => $event->job->uuid()],
            [
                'job_name' => $event->job->resolveName(),
                'feature_key' => $this->settings->jobClassFeatureKey($event->job->resolveName()),
                'queue_connection' => $event->connectionName,
                'queue_name' => $event->job->getQueue(),
                'status' => 'processing',
                'attempts' => $event->job->attempts(),
                'started_at' => now(),
                'finished_at' => null,
                'runtime_ms' => null,
                'error_message' => null,
                'payload_summary' => $this->summary($event->job->payload()),
            ]
        );
    }

    public function processed(JobProcessed $event): void
    {
        $this->heartbeat($event->connectionName, $event->job);

        if ($event->job->resolveName() === TestQueueJob::class) {
            return;
        }

        $this->finish(
            uuid: $event->job->uuid(),
            jobName: $event->job->resolveName(),
            connection: $event->connectionName,
            queue: $event->job->getQueue(),
            attempts: $event->job->attempts(),
            status: 'completed',
        );
    }

    public function failed(JobFailed|JobExceptionOccurred $event): void
    {
        $this->heartbeat($event->connectionName, $event->job);

        if ($event->job->resolveName() === TestQueueJob::class) {
            return;
        }

        $this->finish(
            uuid: $event->job->uuid(),
            jobName: $event->job->resolveName(),
            connection: $event->connectionName,
            queue: $event->job->getQueue(),
            attempts: $event->job->attempts(),
            status: $event instanceof JobExceptionOccurred ? 'retrying' : 'failed',
            error: $event->exception->getMessage(),
        );
    }

    private function finish(
        ?string $uuid,
        string $jobName,
        string $connection,
        ?string $queue,
        int $attempts,
        string $status,
        ?string $error = null,
    ): void {
        $log = QueueJobLog::query()->where('job_uuid', $uuid)->first();
        $finishedAt = now();

        $values = [
            'job_name' => $jobName,
            'feature_key' => $this->settings->jobClassFeatureKey($jobName),
            'queue_connection' => $connection,
            'queue_name' => $queue,
            'status' => $status,
            'attempts' => $attempts,
            'finished_at' => $finishedAt,
            'runtime_ms' => $log?->started_at?->diffInMilliseconds($finishedAt),
            'error_message' => $error ? mb_substr($error, 0, 1000) : null,
        ];

        if ($log) {
            $log->update($values);

            return;
        }

        QueueJobLog::query()->create(['job_uuid' => $uuid, ...$values]);
    }

    private function heartbeat(string $connection, Job $job): void
    {
        // The website clearing its own waiting messages is not a worker.
        if (config('queue.worker_name') === QueueFallbackService::WORKER_NAME) {
            return;
        }

        if ($job instanceof SyncJob || ! app()->runningInConsole()) {
            return;
        }

        $this->workers->heartbeat(
            connection: $connection,
            queues: array_values(array_filter([$job->getQueue()])),
            preserveReportedQueues: true,
        );
    }

    private function summary(array $payload): array
    {
        return [
            'display_name' => $payload['displayName'] ?? null,
            'uuid' => $payload['uuid'] ?? null,
        ];
    }
}
