<?php

namespace Modules\Conversations\Channels\Data;

use Illuminate\Support\Carbon;

/**
 * A delivery receipt normalised out of a channel-specific webhook payload.
 *
 * `state` is always one of: sent, delivered, read, failed.
 */
class DeliveryStatus
{
    public function __construct(
        public readonly string $externalMessageId,
        public readonly string $state,
        public readonly Carbon $occurredAt,
        public readonly ?string $error = null,
    ) {
    }
}
