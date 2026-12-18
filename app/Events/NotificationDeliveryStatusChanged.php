<?php

namespace App\Events;

class NotificationDeliveryStatusChanged
{
    public function __construct(
        public readonly int $deliveryId,
        public readonly string $status,
    ) {}
}
