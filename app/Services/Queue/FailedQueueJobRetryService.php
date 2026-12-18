<?php

namespace App\Services\Queue;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class FailedQueueJobRetryService
{
    public function retry(string $id, ?string $connection = null, ?string $queue = null): string
    {
        if ($connection === null && $queue === null) {
            return $this->runLaravelRetry($id);
        }

        $failedJob = DB::table('failed_jobs')->where('uuid', $id)->first();

        if (! $failedJob) {
            throw ValidationException::withMessages(['job' => 'The failed job is no longer available for retry.']);
        }

        $targetConnection = $connection ?: $failedJob->connection;
        $targetQueue = $queue ?: $failedJob->queue;

        if (config("queue.connections.{$targetConnection}") === null) {
            throw ValidationException::withMessages(['connection' => 'The selected queue connection is not configured.']);
        }

        DB::table('failed_jobs')->where($identifier, $id)->update([
            'connection' => $targetConnection,
            'queue' => $targetQueue,
        ]);

        try {
            return $this->runLaravelRetry($id);
        } catch (Throwable $exception) {
            DB::table('failed_jobs')->where($identifier, $id)->update([
                'connection' => $failedJob->connection,
                'queue' => $failedJob->queue,
            ]);

            throw $exception;
        }
    }

    private function runLaravelRetry(string $id): string
    {
        $exitCode = Artisan::call('queue:retry', ['id' => [$id]]);
        $output = trim(Artisan::output());

        if ($exitCode !== 0) {
            throw new RuntimeException($output ?: 'The failed job could not be retried.');
        }

        return $output;
    }
}
