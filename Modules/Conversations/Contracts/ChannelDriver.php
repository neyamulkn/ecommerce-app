<?php

namespace Modules\Conversations\Contracts;

use Modules\Conversations\Channels\Data\ChannelProfileConfig;
use Modules\Conversations\Channels\Data\ContactProfile;
use Modules\Conversations\Channels\Data\DeliveryStatus;
use Modules\Conversations\Channels\Data\DownloadedMedia;
use Modules\Conversations\Channels\Data\InboundMessage;
use Modules\Conversations\Channels\Data\MessageReaction;
use Modules\Conversations\Channels\Data\SendResult;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Models\ConversationMessageMedia;

/**
 * Everything the Conversations module needs from one messaging channel.
 *
 * The module never talks to a channel API directly — it resolves the driver
 * for a conversation's channel and works against these normalised shapes, so
 * adding a channel means adding a driver and nothing else.
 */
interface ChannelDriver
{
    public function channel(): Channel;

    /**
     * Account the webhook payload belongs to, or null when it is not ours.
     */
    public function resolveAccount(array $payload): ?ChannelAccount;

    public function verifySignature(string $rawBody, ?string $signature, ChannelAccount $account): bool;

    /**
     * Customer messages — and our own echoed messages — carried by one webhook
     * `entry` element.
     *
     * @return InboundMessage[]
     */
    public function parseInboundMessages(array $entry, ChannelAccount $account): array;

    /**
     * Delivery receipts carried by one webhook `entry` element.
     *
     * @return DeliveryStatus[]
     */
    public function parseDeliveryStatuses(array $entry, ChannelAccount $account): array;

    /**
     * Emoji reactions carried by one webhook `entry` element.
     *
     * @return MessageReaction[]
     */
    public function parseReactions(array $entry, ChannelAccount $account): array;

    /**
     * Which Meta app currently owns each thread in this webhook entry.
     *
     * Only meaningful where several apps share a Page. Returns a map of
     * contact id => owning app id (null when we hold it).
     *
     * @return array<string, string|null>
     */
    public function parseThreadOwnership(array $entry, ChannelAccount $account): array;

    /**
     * Hand an outbound message to the channel API.
     *
     * @param  string  $recipientId  The contact's channel-scoped identifier.
     * @param  bool  $outsideWindow  Whether the standard freeform window has
     *                               closed, so the driver can attach whatever
     *                               tag the channel requires to still deliver.
     */
    public function send(ConversationMessage $message, ChannelAccount $account, string $recipientId, bool $outsideWindow = false): SendResult;

    /**
     * Upload a locally stored attachment and return the channel's media id.
     */
    public function uploadMedia(ChannelAccount $account, ConversationMessageMedia $media): ?string;

    /**
     * Fetch an inbound attachment described by a channel-specific payload.
     */
    public function downloadMedia(ChannelAccount $account, array $mediaPayload): ?DownloadedMedia;

    /**
     * Look up a contact's public profile, when the channel exposes one.
     */
    public function fetchProfile(ChannelAccount $account, string $externalId): ?ContactProfile;

    /**
     * Tell the channel the conversation has been read by an agent. Best effort:
     * failures here must never block the Inbox.
     */
    public function markSeen(ChannelAccount $account, Conversation $conversation, ChannelContact $contact): void;

    /**
     * Show or hide the "business is typing" bubble. Best effort.
     */
    public function sendTypingIndicator(ChannelAccount $account, ChannelContact $contact, bool $typing = true): void;

    /**
     * Claim a thread another connected app currently owns, so our reply can be
     * delivered. Returns false when the channel has no handover concept or the
     * claim was refused.
     */
    public function takeThreadControl(ChannelAccount $account, ChannelContact $contact): bool;

    /**
     * Whether this channel exposes configurable conversation entry points.
     */
    public function supportsProfileSetup(): bool;

    /**
     * Push greeting, ice breakers and persistent menu to the channel.
     *
     * @return array{ok: bool, message: string}
     */
    public function pushProfileSetup(ChannelAccount $account, ChannelProfileConfig $config): array;

    /**
     * Probe the credentials on an account.
     *
     * @return array{ok: bool, message: string, details?: array}
     */
    public function verifyConnection(ChannelAccount $account): array;

    /**
     * Confirm a Meta app is subscribed to this account's webhooks.
     *
     * @return array{ok: bool, message: string, details?: array}
     */
    public function verifyWebhookSubscription(ChannelAccount $account): array;
}
