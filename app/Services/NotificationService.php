<?php

namespace App\Services;

use App\Events\DatabaseNotificationCreated;
use App\Http\Resources\NotificationRecipientResource;
use App\Jobs\SendNotificationDeliveryJob;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\NotificationUser;
use App\Services\Queue\QueueDispatchService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

class NotificationService
{
    public const CHANNEL_DATABASE = 'database';

    public const EXTERNAL_CHANNELS = ['email', 'sms', 'whatsapp', 'slack', 'push'];

    public const BROADCAST_CHANNELS = ['slack'];

    private const DELIVERY_ONLY_DATA_KEYS = [
        'email_to',
        'to_email',
        'email_subject',
        'email_html',
        'email_template',
        'email_template_key',
        'email_module',
        'email_template_data',
        'email_list_unsubscribe_url',
        'email_attachments',
        'sms_to',
        'sms_message',
        'whatsapp_to',
        'whatsapp_template',
        'whatsapp_template_parameters',
        'whatsapp_language',
        'push_token',
        'push_tokens',
        'sender_account_id',
        'sender_account_locked',
        'notification_usage',
    ];

    public function __construct(
        private readonly NotificationSettingsService $settings,
        private readonly NotificationDeliveryService $deliveries,
        private readonly RealtimeSettingsService $realtime,
    ) {}

    public function send(
        string $type,
        ?string $title,
        ?string $message,
        array|int|string|null $recipientIds,
        ?Model $notifiable = null,
        array $data = [],
        ?int $createdBy = null,
        string $channel = 'database',
        int $priority = 1,
        ?string $panel = null,
        array|string|null $channels = null,
        ?string $idempotencyKey = null,
    ): Notification {
        $recipientIds = $this->normalizeRecipientIds($recipientIds);
        $channels = $this->settings->notificationChannels($channels, $channel);

        if (in_array('email', $channels, true)
            && blank($data['email_template_key'] ?? null)
            && blank($data['email_template'] ?? null)
            && blank($data['email_html'] ?? null)) {
            $data['email_template_key'] = 'core.notification';
        }

        $deliveryData = $this->normalizeInternalNavigationUrls($data);
        $notificationData = Arr::except($deliveryData, self::DELIVERY_ONLY_DATA_KEYS);
        $deliveryIds = [];

        if ($idempotencyKey) {
            $existing = Notification::query()->where('idempotency_key', $idempotencyKey)->first();

            if ($existing) {
                $deliveryIds = $existing->deliveries()
                    ->whereNotIn('status', [NotificationDelivery::STATUS_SENT, NotificationDelivery::STATUS_SKIPPED])
                    ->pluck('id')
                    ->all();
                $this->sendOrQueueDeliveries($deliveryIds, $recipientIds, $createdBy);

                return $existing;
            }
        }

        $notification = DB::transaction(function () use (
            $type,
            $title,
            $message,
            $recipientIds,
            $notifiable,
            $deliveryData,
            $notificationData,
            $createdBy,
            $channels,
            $priority,
            $panel,
            $idempotencyKey,
            &$deliveryIds
        ): Notification {
            $notification = Notification::create([
                'type' => $type,
                'idempotency_key' => $idempotencyKey,
                'title' => $title,
                'message' => $message,
                'notifiable_id' => $notifiable?->getKey(),
                'notifiable_type' => $notifiable ? get_class($notifiable) : null,
                'data' => [
                    ...$notificationData,
                    'channels' => $channels,
                ],
                'created_by' => $createdBy,
                'channel' => count($channels) === 1 ? $channels[0] : 'multi',
                'priority' => $priority,
            ]);

            if (in_array(self::CHANNEL_DATABASE, $channels, true) && $recipientIds !== []) {
                $this->createDatabaseRecipients($notification, $recipientIds, $panel);
            }

            $deliveryIds = $this->createExternalDeliveries($notification, $recipientIds, $channels, $deliveryData);

            return $notification;
        });

        $this->broadcastDatabaseRecipients($notification, $recipientIds);
        $this->sendOrQueueDeliveries($deliveryIds, $recipientIds, $createdBy);

        return $notification;
    }

    private function createDatabaseRecipients(Notification $notification, array $recipientIds, ?string $panel): void
    {
        $now = now();
        $rows = [];

        foreach ($recipientIds as $userId) {
            $rows[] = [
                'notification_id' => $notification->id,
                'user_id' => $userId,
                'panel' => $panel,
                'seen_at' => null,
                'read_at' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            NotificationUser::insertOrIgnore($rows);
        }
    }

    private function createExternalDeliveries(Notification $notification, array $recipientIds, array $channels, array $data): array
    {
        $externalChannels = array_values(array_intersect($channels, self::EXTERNAL_CHANNELS));

        if ($externalChannels === []) {
            return [];
        }

        $broadcastChannels = array_values(array_intersect($externalChannels, self::BROADCAST_CHANNELS));
        $recipientChannels = array_values(array_diff($externalChannels, self::BROADCAST_CHANNELS));
        $now = now();
        $rows = [];

        foreach ($recipientChannels as $channel) {
            $channelRecipientIds = $recipientIds !== [] ? $recipientIds : [null];

            foreach ($channelRecipientIds as $userId) {
                $rows[] = [
                    'notification_id' => $notification->id,
                    'user_id' => $userId,
                    'channel' => $channel,
                    'provider' => $this->providerFor($channel),
                    'communication_account_id' => $data['sender_account_id'] ?? null,
                    'status' => NotificationDelivery::STATUS_PENDING,
                    'attempts' => 0,
                    'payload' => json_encode($data),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }

        foreach ($broadcastChannels as $channel) {
            $rows[] = [
                'notification_id' => $notification->id,
                'user_id' => null,
                'channel' => $channel,
                'provider' => $this->providerFor($channel),
                'communication_account_id' => $data['sender_account_id'] ?? null,
                'status' => NotificationDelivery::STATUS_PENDING,
                'attempts' => 0,
                'payload' => json_encode($data),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows === []) {
            return [];
        }

        NotificationDelivery::insert($rows);

        return NotificationDelivery::query()
            ->where('notification_id', $notification->id)
            ->whereIn('channel', $externalChannels)
            ->pluck('id')
            ->all();
    }

    private function sendOrQueueDeliveries(array $deliveryIds, array $recipientIds, ?int $createdBy = null): void
    {
        $recipientCount = max(count($recipientIds), 1);
        $shouldQueue = $this->settings->shouldQueueExternalDelivery($recipientCount);

        foreach ($deliveryIds as $deliveryId) {
            if (! $shouldQueue) {
                $this->deliveries->send((int) $deliveryId);

                continue;
            }

            QueueDispatchService::dispatch(
                feature: 'notification_delivery',
                job: new SendNotificationDeliveryJob((int) $deliveryId),
                createdBy: $createdBy
            );
        }
    }

    private function broadcastDatabaseRecipients(Notification $notification, array $recipientIds): void
    {
        if ($recipientIds === [] || ! $this->realtime->configureBroadcasting()) {
            return;
        }

        $recipients = NotificationUser::query()
            ->with(['notification.creator:id,name,photo'])
            ->where('notification_id', $notification->id)
            ->whereIn('user_id', $recipientIds)
            ->get();

        foreach ($recipients as $recipient) {
            try {
                broadcast(new DatabaseNotificationCreated(
                    userId: (int) $recipient->user_id,
                    recipient: (new NotificationRecipientResource($recipient))->resolve(request()),
                    panel: $recipient->panel,
                ));
            } catch (Throwable $exception) {
                Log::warning('Realtime notification broadcast failed.', [
                    'notification_id' => $notification->id,
                    'user_id' => $recipient->user_id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }
    }

    private function normalizeRecipientIds(array|int|string|null $recipientIds): array
    {
        if ($recipientIds === null || $recipientIds === '') {
            return [];
        }

        if (! is_array($recipientIds)) {
            $recipientIds = [$recipientIds];
        }

        return collect($recipientIds)
            ->map(fn (mixed $id): int => (int) $id)
            ->filter(fn (int $id): bool => $id > 0)
            ->unique()
            ->values()
            ->all();
    }

    private function normalizeInternalNavigationUrls(array $data): array
    {
        $internalHosts = collect([
            parse_url((string) config('app.url'), PHP_URL_HOST),
            app()->runningInConsole() ? null : request()->getHost(),
        ])
            ->filter()
            ->map(fn (string $host): string => strtolower($host))
            ->unique()
            ->all();

        foreach (['route', 'url', 'action_url'] as $key) {
            $value = $data[$key] ?? null;
            if (! is_string($value) || ! filter_var($value, FILTER_VALIDATE_URL)) {
                continue;
            }

            $host = strtolower((string) parse_url($value, PHP_URL_HOST));
            if ($host === '' || ! in_array($host, $internalHosts, true)) {
                continue;
            }

            $path = (string) (parse_url($value, PHP_URL_PATH) ?: '/');
            $query = parse_url($value, PHP_URL_QUERY);
            $fragment = parse_url($value, PHP_URL_FRAGMENT);
            $data[$key] = $path
                .($query !== null ? '?'.$query : '')
                .($fragment !== null ? '#'.$fragment : '');
        }

        return $data;
    }

    private function providerFor(string $channel): ?string
    {
        $settings = $this->settings->all(true);

        return match ($channel) {
            'sms' => data_get($settings, 'sms.provider'),
            'whatsapp' => data_get($settings, 'whatsapp.provider'),
            'slack' => 'webhook',
            'push' => data_get($settings, 'push.provider'),
            default => null,
        };
    }

    public function sendToUser(
        int $userId,
        string $type,
        ?string $title = null,
        ?string $message = null,
        ?Model $notifiable = null,
        array $data = [],
        ?int $createdBy = null,
        string $channel = 'database',
        int $priority = 1,
        ?string $panel = null,
        array|string|null $channels = null,
        ?string $idempotencyKey = null,
    ): Notification {
        return $this->send(
            type: $type,
            title: $title,
            message: $message,
            recipientIds: [$userId],
            notifiable: $notifiable,
            data: $data,
            createdBy: $createdBy,
            channel: $channel,
            priority: $priority,
            panel: $panel,
            channels: $channels,
            idempotencyKey: $idempotencyKey,
        );
    }

    /**
     * Marks the user's unread notifications about a record as read, e.g. once they open the conversation a
     * notification pointed at. Returns how many were marked.
     */
    public function markReadFor(int $userId, Model $notifiable): int
    {
        $ids = NotificationUser::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->whereHas('notification', fn ($query) => $query
                ->where('notifiable_type', $notifiable->getMorphClass())
                ->where('notifiable_id', $notifiable->getKey()))
            ->pluck('id');

        if ($ids->isEmpty()) {
            return 0;
        }

        $now = now();
        NotificationUser::query()->whereKey($ids)->whereNull('seen_at')->update(['seen_at' => $now]);

        return NotificationUser::query()->whereKey($ids)->update(['read_at' => $now]);
    }
}
