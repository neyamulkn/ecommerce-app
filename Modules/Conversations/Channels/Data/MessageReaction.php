<?php

namespace Modules\Conversations\Channels\Data;

/**
 * An emoji reaction a contact placed on (or removed from) one of our messages.
 */
class MessageReaction
{
    public function __construct(
        public readonly string $externalMessageId,
        public readonly string $senderId,
        public readonly ?string $emoji,
        public readonly bool $removed = false,
    ) {
    }
}
