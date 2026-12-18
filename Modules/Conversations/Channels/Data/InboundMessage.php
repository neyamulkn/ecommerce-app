<?php

namespace Modules\Conversations\Channels\Data;

use Illuminate\Support\Carbon;

/**
 * A message normalised out of a channel-specific webhook payload.
 *
 * Usually a customer message, but Messenger and Instagram also echo back
 * anything an agent sent from the native Page/Instagram inbox — those arrive
 * here with an outbound direction so the timeline stays complete.
 */
class InboundMessage
{
    public function __construct(
        public readonly ?string $externalId,
        public readonly string $senderId,
        public readonly ?string $senderName,
        public readonly string $type,
        public readonly ?string $body,
        public readonly array $mediaPayload,
        public readonly ?Carbon $sentAt,
        public readonly array $raw,
        public readonly ?string $senderPhone = null,
        public readonly ?string $replyToExternalId = null,
        public readonly string $direction = 'inbound',
        /** Contact the conversation belongs to, which for an echo is the recipient. */
        public readonly ?string $contactId = null,
        /** Instagram only: the public comment this message came from. */
        public readonly ?string $sourceCommentId = null,
    ) {
    }

    /**
     * The contact this message belongs to — the sender, unless we are looking
     * at our own echoed message, where it is whoever received it.
     */
    public function conversationContactId(): string
    {
        return $this->contactId ?: $this->senderId;
    }

    public function isEcho(): bool
    {
        return $this->direction === 'outbound';
    }

    public function hasMedia(): bool
    {
        return $this->mediaPayload !== [] && in_array($this->type, ['image', 'document', 'audio', 'video', 'sticker'], true);
    }

    public function preview(): string
    {
        return $this->body ?: ucfirst(str_replace('_', ' ', $this->type));
    }
}
