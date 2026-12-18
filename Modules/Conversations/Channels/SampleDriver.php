<?php

namespace Modules\Conversations\Channels;

use Illuminate\Support\Str;
use Modules\Conversations\Channels\Data\ChannelProfileConfig;
use Modules\Conversations\Channels\Data\ContactProfile;
use Modules\Conversations\Channels\Data\DownloadedMedia;
use Modules\Conversations\Channels\Data\SendResult;
use Modules\Conversations\Contracts\ChannelDriver;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Models\ConversationMessageMedia;

/**
 * Sandbox driver for imported sample conversations.
 *
 * It never calls Meta: replies "succeed" locally so staff can exercise the
 * full Inbox flow (reply, assign, close, automations) without real credentials.
 */
class SampleDriver implements ChannelDriver
{
    public const PROVIDER = 'sample';

    public function __construct(private readonly Channel $channel)
    {
    }

    public function channel(): Channel
    {
        return $this->channel;
    }

    public function resolveAccount(array $payload): ?ChannelAccount
    {
        return null;
    }

    public function verifySignature(string $rawBody, ?string $signature, ChannelAccount $account): bool
    {
        return false;
    }

    public function parseInboundMessages(array $entry, ChannelAccount $account): array
    {
        return [];
    }

    public function parseDeliveryStatuses(array $entry, ChannelAccount $account): array
    {
        return [];
    }

    public function parseReactions(array $entry, ChannelAccount $account): array
    {
        return [];
    }

    public function parseThreadOwnership(array $entry, ChannelAccount $account): array
    {
        return [];
    }

    public function send(ConversationMessage $message, ChannelAccount $account, string $recipientId, bool $outsideWindow = false): SendResult
    {
        return SendResult::sent('sample.out.'.Str::uuid(), ['sample' => true, 'outside_window' => $outsideWindow]);
    }

    public function uploadMedia(ChannelAccount $account, ConversationMessageMedia $media): ?string
    {
        return 'sample.media.'.$media->id;
    }

    public function downloadMedia(ChannelAccount $account, array $mediaPayload): ?DownloadedMedia
    {
        return null;
    }

    public function fetchProfile(ChannelAccount $account, string $externalId): ?ContactProfile
    {
        return null;
    }

    public function markSeen(ChannelAccount $account, Conversation $conversation, ChannelContact $contact): void
    {
    }

    public function sendTypingIndicator(ChannelAccount $account, ChannelContact $contact, bool $typing = true): void
    {
    }

    public function takeThreadControl(ChannelAccount $account, ChannelContact $contact): bool
    {
        return true;
    }

    public function supportsProfileSetup(): bool
    {
        return false;
    }

    public function pushProfileSetup(ChannelAccount $account, ChannelProfileConfig $config): array
    {
        return ['ok' => false, 'message' => 'Sample accounts cannot push a channel profile.'];
    }

    public function verifyConnection(ChannelAccount $account): array
    {
        return ['ok' => true, 'message' => 'Sample account: replies are simulated locally and never reach Meta.'];
    }

    public function verifyWebhookSubscription(ChannelAccount $account): array
    {
        return ['ok' => true, 'message' => 'Sample account: no webhook subscription is needed.'];
    }
}
