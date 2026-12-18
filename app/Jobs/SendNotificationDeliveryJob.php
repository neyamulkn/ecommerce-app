<?php

namespace App\Jobs;

use App\Events\NotificationDeliveryStatusChanged;
use App\Models\NotificationDelivery;
use App\Services\NotificationDeliveryService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class SendNotificationDeliveryJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public int $timeout = 30;

    public function __construct(public readonly int $deliveryId) {}

    public function handle(NotificationDeliveryService $deliveries): void
    {
        $deliveries->send($this->deliveryId);
    }

    public function backoff(): array
    {
        return [60, 300, 900];
    }

    public function failed(Throwable $exception): void
    {
        NotificationDelivery::query()->whereKey($this->deliveryId)->update([
            'status' => NotificationDelivery::STATUS_FAILED,
            'failed_at' => now(),
            'error_message' => mb_substr($exception->getMessage(), 0, 1000),
        ]);
        event(new NotificationDeliveryStatusChanged($this->deliveryId, NotificationDelivery::STATUS_FAILED));
    }
}
