<?php

namespace Modules\Conversations\Channels\Data;

/**
 * Outcome of handing a message to a channel's send API.
 */
class SendResult
{
    private function __construct(
        public readonly bool $success,
        public readonly ?string $externalMessageId,
        public readonly ?string $error,
        public readonly ?array $raw,
    ) {
    }

    public static function sent(?string $externalMessageId, ?array $raw = null): self
    {
        return new self(true, $externalMessageId, null, $raw);
    }

    public static function failed(string $error, ?array $raw = null): self
    {
        return new self(false, null, $error, $raw);
    }
}
