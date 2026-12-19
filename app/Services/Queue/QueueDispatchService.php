<?php

namespace App\Services\Queue;

use App\Models\QueueJobLog;
use App\Support\ModuleStatus;
use Illuminate\Contracts\Queue\ShouldQueue;
use RuntimeException;
use Throwable;

class QueueDispatchService
{
    public function __construct(
        protected QueueSettingsCacheService $cache,
        protected QueueSettingsService $settings,
        protected QueueFallbackService $fallback,
    ) {}

    public static function dispatch(string $feature, object $job, bool $afterCommit = true, ?int $createdBy = null, bool $allowSyncFallback = true, bool $afterResponse = false): mixed
    {
        return app(self::class)->dispatchJob($feature, $job, $afterCommit, $createdBy, $allowSyncFallback, $afterResponse);
    }

    /**
     * With $afterResponse, a web request runs the job right after the response
     * is sent instead of waiting for the next worker pass. If it throws, it
     * falls back to the queue so its retries still apply.
     *
     * Emails and messages never depend on a worker: without one they are stored
     * and sent by QueueFallbackService after the response.
     */
    public function dispatchJob(string $feature, object $job, bool $afterCommit = true, ?int $createdBy = null, bool $allowSyncFallback = true, bool $afterResponse = false): mixed
    {
        $settings = $this->cache->remember();
        $global = $settings['global'];
        $featureSetting = $settings['features'][$feature] ?? null;

        if ($featureSetting && ! empty($featureSetting['module_slug']) && ! ModuleStatus::enabled($featureSetting['module_slug'])) {
            $this->log($feature, $job, 'skipped', null, null, 0, 'The owning module is not enabled.', $createdBy);

            throw new RuntimeException("Queue feature [{$feature}] is unavailable because its module is not enabled.");
        }

        if ($global['maintenance_mode'] ?? false) {
            $this->log($feature, $job, 'skipped', $global['default_connection'] ?? null, $global['default_queue'] ?? null, 0, 'Queue maintenance mode is active.', $createdBy);

            return $allowSyncFallback ? dispatch_sync($job) : throw new RuntimeException('Asynchronous queue processing is unavailable while queue maintenance is active.');
        }

        if ($featureSetting && ! ($featureSetting['is_enabled'] ?? true)) {
            $this->log($feature, $job, 'skipped', null, null, 0, 'Feature queue is disabled.', $createdBy);

            return $allowSyncFallback ? null : throw new RuntimeException("Queue processing is disabled for [{$feature}].");
        }

        $connection = (string) config('queue.default', 'database');
        $queue = $this->settings->sanitizeQueueName($featureSetting['queue_name'] ?? $global['default_queue'] ?? 'default');
        $delay = (int) ($featureSetting['delay_seconds'] ?? $global['default_delay_seconds'] ?? 0);
        $runAsync = (bool) ($global['async_enabled'] ?? true) && (bool) ($featureSetting['run_async'] ?? true);

        try {
            $this->applyJobOptions($job, $connection, $queue, $delay, $afterCommit, $featureSetting, $global);

            if ($delay === 0 && $job instanceof ShouldQueue && $this->fallback->handles($feature, $queue)) {
                $job->onConnection($this->fallback->connection())->onQueue(QueueFallbackService::QUEUE);
                $result = dispatch($job);
                $this->fallback->runAfterResponse();

                return $result;
            }

            if (! $runAsync || ! $job instanceof ShouldQueue || $connection === 'sync') {
                if (! $allowSyncFallback && $job instanceof ShouldQueue) {
                    throw new RuntimeException('This operation requires an asynchronous queue worker. Configure database, Redis, or SQS queue processing first.');
                }

                return dispatch_sync($job);
            }

            if ($afterResponse && $delay === 0 && ! app()->runningInConsole()) {
                app()->terminating(function () use ($feature, $job, $connection, $queue, $createdBy): void {
                    try {
                        dispatch_sync($job);
                    } catch (Throwable $exception) {
                        report($exception);
                        $this->log($feature, $job, 'requeued', $connection, $queue, 1, $exception->getMessage(), $createdBy);
                        dispatch($job);
                    }
                });

                return null;
            }

            $result = dispatch($job);

            return $result;
        } catch (Throwable $exception) {
            $this->log($feature, $job, 'failed', $connection, $queue, 0, $exception->getMessage(), $createdBy);

            if (! $allowSyncFallback) {
                throw $exception;
            }

            return dispatch_sync($job);
        }
    }

    protected function applyJobOptions(object $job, string $connection, string $queue, int $delay, bool $afterCommit, ?array $feature, array $global): void
    {
        if (method_exists($job, 'onConnection')) {
            $job->onConnection($connection);
        }

        if (method_exists($job, 'onQueue')) {
            $job->onQueue($queue);
        }

        if ($delay > 0 && method_exists($job, 'delay')) {
            $job->delay(now()->addSeconds($delay));
        }

        if ($afterCommit && method_exists($job, 'afterCommit')) {
            $job->afterCommit();
        }

        foreach (['tries', 'timeout', 'max_exceptions'] as $attribute) {
            $value = $feature[$attribute] ?? ($attribute === 'tries' ? $global['default_tries'] ?? null : ($attribute === 'timeout' ? $global['default_timeout'] ?? null : null));
            $property = $attribute === 'max_exceptions' ? 'maxExceptions' : $attribute;

            if ($value !== null && property_exists($job, $property)) {
                $job->{$property} = (int) $value;
            }
        }

        if (($feature['backoff_seconds'] ?? null) !== null && property_exists($job, 'backoff')) {
            $job->backoff = (int) $feature['backoff_seconds'];
        }
    }

    protected function log(string $feature, object $job, string $status, ?string $connection, ?string $queue, int $attempts, ?string $error, ?int $createdBy): void
    {
        QueueJobLog::create([
            'job_uuid' => method_exists($job, 'uuid') ? $job->uuid() : null,
            'job_name' => $job::class,
            'feature_key' => $feature,
            'queue_connection' => $connection,
            'queue_name' => $queue,
            'status' => $status,
            'attempts' => $attempts,
            'error_message' => $error,
            'payload_summary' => ['source' => 'QueueDispatchService'],
            'created_by' => $createdBy,
        ]);
    }
}
