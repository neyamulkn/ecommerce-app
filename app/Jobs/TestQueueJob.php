<?php

namespace App\Jobs;

use App\Models\QueueJobLog;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class TestQueueJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 30;

    public function __construct(
        public readonly string $testRunId,
        public readonly ?int $createdBy = null,
    ) {}

    public function handle(): void
    {
        QueueJobLog::query()->updateOrCreate(['job_uuid' => $this->testRunId], [
            'job_name' => self::class,
            'feature_key' => 'test_job',
            'queue_connection' => $this->connection,
            'queue_name' => $this->queue,
            'status' => 'completed',
            'attempts' => 1,
            'started_at' => now(),
            'finished_at' => now(),
            'runtime_ms' => 1,
            'payload_summary' => ['message' => 'Admin test queue job completed.'],
            'created_by' => $this->createdBy,
        ]);
    }

    public function failed(?Throwable $exception): void
    {
        QueueJobLog::query()
            ->where('job_uuid', $this->testRunId)
            ->update([
                'status' => 'failed',
                'finished_at' => now(),
                'error_message' => $exception ? mb_substr($exception->getMessage(), 0, 1000) : 'Test queue job failed.',
            ]);
    }
}
