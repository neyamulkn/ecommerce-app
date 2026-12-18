<?php

namespace Modules\Marketing\Services;

use App\Services\CommunicationAccountService;
use App\Services\Queue\QueueHealthService;

class MarketingCampaignReadinessService
{
    public function __construct(
        private readonly CommunicationAccountService $communicationAccounts,
        private readonly QueueHealthService $queueHealth,
    ) {}

    public function status(): array
    {
        return [
            'channels' => collect(['email', 'sms', 'whatsapp'])
                ->mapWithKeys(fn (string $channel): array => [
                    $channel => [
                        'configured' => $this->communicationAccounts->hasReady($channel, 'marketing'),
                    ],
                ])->all(),
            ...$this->systemStatus(),
        ];
    }

    public function systemStatus(): array
    {
        $queue = $this->queueHealth->dashboard();

        return [
            'queue' => $this->queueStatus($queue),
            'scheduler' => [
                'ready' => $queue['scheduler_status'] === 'online',
                'last_activity_at' => $queue['last_scheduler_heartbeat'],
                'message' => $queue['scheduler_status'] === 'online'
                    ? 'Scheduler activity was detected.'
                    : 'No scheduler activity was detected.',
            ],
        ];
    }

    private function queueStatus(array $queue): array
    {
        $global = $queue['global'];
        $connection = (string) config('queue.default', 'database');
        $connectionReady = in_array(data_get($queue, 'connection_status.status'), ['ok', 'configured'], true);
        $backgroundEnabled = $global->async_enabled && $connection !== 'sync';
        $workerOnline = (int) $queue['online_workers'] > 0;

        $ready = ! $global->maintenance_mode
                && $connectionReady
                && $backgroundEnabled
                && $workerOnline;

        $message = match (true) {
            $global->maintenance_mode => 'Queue maintenance is currently active.',
            ! $connectionReady => 'The selected queue connection is not available.',
            ! $backgroundEnabled => 'Background queue processing is not enabled.',
            ! $workerOnline => 'No recent queue worker activity was detected.',
            default => 'Queue worker activity was detected.',
        };

        return [
            'ready' => $ready,
            'message' => $message,
            'connection' => $connection,
            'maintenance_mode' => (bool) $global->maintenance_mode,
            'background_enabled' => $backgroundEnabled,
            'worker_online' => $workerOnline,
            'last_activity_at' => $queue['last_worker_heartbeat'],
        ];
    }
}
