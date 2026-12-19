<?php

namespace App\Services\Queue;

use App\Models\QueueWorkerHeartbeat;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Throwable;

/**
 * Keeps emails and messages moving when no queue worker is running.
 *
 * The job is stored first, so nothing is lost. The web request that created it
 * then works the queue after its response is sent, and any later request (or
 * the scheduler) picks up what is left, including retries. While a worker is
 * online this does nothing.
 */
class QueueFallbackService
{
    /** Short jobs people are waiting for. Imports, backups and campaigns always need a worker. */
    public const FEATURES = [
        'notification_delivery',
        'contact_form_email',
        'send_inbox_enquiry_reply',
        'inbox_delivery',
        'conversation_messages',
    ];

    public const QUEUE = 'high';

    public const WORKER_NAME = 'website';

    private const CHECK_KEY = 'queue_fallback:checked';

    private const LOCK_KEY = 'queue_fallback:running';

    private const CHECK_EVERY_SECONDS = 60;

    private const WORKER_SILENT_MINUTES = 3;

    private bool $webRequest;

    private bool $hasNewJobs = false;

    public function __construct()
    {
        $this->webRequest = ! app()->runningInConsole();
    }

    public function actAsWebRequest(bool $webRequest = true): void
    {
        $this->webRequest = $webRequest;
    }

    public function handles(string $feature, string $queue): bool
    {
        return $this->webRequest
            && in_array($feature, self::FEATURES, true)
            && ! $this->workerOnline($queue);
    }

    /** Immediate mode has nowhere to store a job, so waiting emails use the database queue. */
    public function connection(): string
    {
        $connection = (string) config('queue.default', 'database');

        return $connection === 'sync' ? 'database' : $connection;
    }

    public function runAfterResponse(): void
    {
        $this->hasNewJobs = true;
    }

    /** Runs at the end of every web request. Other than once a minute it costs one cache read. */
    public function finishRequest(): void
    {
        if (! $this->webRequest) {
            return;
        }

        try {
            if (! $this->hasNewJobs && ! Cache::add(self::CHECK_KEY, true, self::CHECK_EVERY_SECONDS)) {
                return;
            }

            $this->hasNewJobs = false;
            $this->work($this->responseIsAlreadySent() ? 25 : 10);
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    /** Works waiting jobs for at most the given seconds. Returns how many were tried. */
    public function work(int $seconds): int
    {
        if ($this->waiting() === 0 || $this->workerOnline(self::QUEUE)) {
            return 0;
        }

        $lock = Cache::lock(self::LOCK_KEY, $seconds + 60);

        if (! $lock->get()) {
            return 0;
        }

        ignore_user_abort(true);
        $stopAt = microtime(true) + $seconds;
        $tried = 0;
        $workerName = config('queue.worker_name');
        config(['queue.worker_name' => self::WORKER_NAME]);

        try {
            do {
                Artisan::call('queue:work', [
                    'connection' => $this->connection(),
                    '--queue' => self::QUEUE,
                    '--once' => true,
                    '--sleep' => 0,
                    '--backoff' => 60,
                ]);
                $tried++;
            } while (microtime(true) < $stopAt && $this->waiting() > 0);
        } finally {
            config(['queue.worker_name' => $workerName]);
            $lock->release();
        }

        return $tried;
    }

    public function waiting(): int
    {
        try {
            return (int) Queue::connection($this->connection())->pendingSize(self::QUEUE);
        } catch (Throwable) {
            return 0;
        }
    }

    public function workerOnline(string $queue): bool
    {
        return QueueWorkerHeartbeat::query()
            ->where('status', 'online')
            ->where('queue_connection', (string) config('queue.default', 'database'))
            ->where('last_seen_at', '>=', now()->subMinutes(self::WORKER_SILENT_MINUTES))
            ->get(['queues'])
            ->contains(fn (QueueWorkerHeartbeat $worker): bool => in_array($queue, (array) $worker->queues, true));
    }

    /** PHP-FPM and LiteSpeed let the browser go before this runs; other servers keep it waiting. */
    private function responseIsAlreadySent(): bool
    {
        return function_exists('fastcgi_finish_request') || function_exists('litespeed_finish_request');
    }
}
