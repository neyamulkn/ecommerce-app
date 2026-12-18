<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class DatabaseNotificationCreated implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;
    use SerializesModels;

    public function __construct(
        public readonly int $userId,
        public readonly array $recipient,
        public readonly ?string $panel = null,
    ) {
    }

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel("notifications.{$this->userId}");
    }

    public function broadcastAs(): string
    {
        return 'database.notification.created';
    }

    public function broadcastWith(): array
    {
        return [
            'recipient' => $this->recipient,
            'panel' => $this->panel,
        ];
    }
}
