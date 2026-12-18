<?php

namespace App\Services\Queue;

use App\Models\QueueWorkerHeartbeat;
use Illuminate\Support\Facades\Schema;
use Throwable;

class QueueAvailabilityService
{
    public function __construct(private readonly QueueSettingsCacheService $settings) {}

    public function forFeature(string $feature, string $fallbackQueue = 'default'): array
    {
        try {
            $settings = $this->settings->remember();
            $featureSettings = $settings['features'][$feature] ?? [];
            $queue = (string) ($featureSettings['queue_name'] ?? $fallbackQueue);

            return $this->status($queue, $settings['global'] ?? [], $featureSettings);
        } catch (Throwable) {
            return $this->unavailable($fallbackQueue);
        }
    }

    public function forQueue(string $queue): array
    {
        try {
            $settings = $this->settings->remember();

            return $this->status($queue, $settings['global'] ?? []);
        } catch (Throwable) {
            return $this->unavailable($queue);
        }
    }

    private function status(string $queue, array $global, array $feature = []): array
    {
        $connection = (string) config('queue.default', 'database');
        $base = [
            'connection' => $connection,
            'queue' => $queue,
            'worker_online' => false,
            'can_queue' => false,
        ];

        if ($feature && ! ($feature['is_enabled'] ?? true)) {
            return [
                ...$base,
                'state' => 'unavailable',
                'message' => 'Background translation is disabled in Queue Setup.',
            ];
        }

        if ($connection === 'sync' || ! ($global['is_enabled'] ?? true) || ! ($global['async_enabled'] ?? true)) {
            return [
                ...$base,
                'state' => 'unavailable',
                'message' => 'Background processing is not enabled. Choose an asynchronous queue in Queue Setup.',
            ];
        }

        if (($feature && ! ($feature['run_async'] ?? true)) || ($global['maintenance_mode'] ?? false)) {
            return [
                ...$base,
                'state' => 'unavailable',
                'message' => ($global['maintenance_mode'] ?? false)
                    ? 'Queue maintenance mode is active. Turn it off before starting bulk translation.'
                    : 'Background translation is not enabled in Queue Setup.',
            ];
        }

        try {
            if (! Schema::hasTable('queue_worker_heartbeats')) {
                throw new \RuntimeException('Worker heartbeat table is unavailable.');
            }

            $workerOnline = QueueWorkerHeartbeat::query()
                ->where('status', 'online')
                ->where('queue_connection', $connection)
                ->whereJsonContains('queues', $queue)
                ->where('last_seen_at', '>=', now()->subMinutes(5))
                ->exists();

            return [
                ...$base,
                'state' => $workerOnline ? 'ready' : 'waiting',
                'worker_online' => $workerOnline,
                'can_queue' => true,
                'message' => $workerOnline
                    ? 'The translation worker is ready. You may close this page after starting.'
                    : 'No active translation worker was detected. You can queue this job, but it will start only when the worker runs.',
            ];
        } catch (Throwable) {
            return [
                ...$base,
                'state' => 'unavailable',
                'message' => 'Queue readiness could not be verified. Check Queue Setup before starting bulk translation.',
            ];
        }
    }

    private function unavailable(string $queue): array
    {
        return [
            'connection' => (string) config('queue.default', 'database'),
            'queue' => $queue,
            'worker_online' => false,
            'can_queue' => false,
            'state' => 'unavailable',
            'message' => 'Queue readiness could not be verified. Check Queue Setup before starting bulk processing.',
        ];
    }
}
