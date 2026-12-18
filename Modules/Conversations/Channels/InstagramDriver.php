<?php

namespace Modules\Conversations\Channels;

use Illuminate\Support\Carbon;
use Modules\Conversations\Channels\Data\ContactProfile;
use Modules\Conversations\Channels\Data\InboundMessage;
use Modules\Conversations\Channels\Data\SendResult;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ConversationMessage;

/**
 * Instagram Direct.
 *
 * Instagram messaging rides on the Messenger Platform: the same
 * entry[].messaging[] webhook shape and the same Send API body, addressed to
 * the Instagram professional account id instead of a Page id. What differs is
 * the profile fields, the story-specific message types, and the fact that
 * webhook subscriptions live on the linked Facebook Page.
 */
class InstagramDriver extends MessengerDriver
{
    public function channel(): Channel
    {
        return Channel::Instagram;
    }

    /**
     * Instagram messaging uses the linked Page's token, so the token identifies
     * the Page rather than the Instagram account — the configured id cannot be
     * matched against it, and is resolved separately when permissions allow.
     */
    protected function identityMismatch(ChannelAccount $account, array $token): ?string
    {
        return null;
    }

    /**
     * Only the messaging scope is required. instagram_basic is requested
     * alongside it in most setups but Meta does not always grant it, and
     * messages still flow without it — so it is reported as a warning.
     *
     * @return string[]
     */
    protected function requiredScopes(): array
    {
        return ['instagram_manage_messages'];
    }

    /**
     * Instagram needs the same Page-level subscription as Messenger, plus the
     * ability to resolve which Instagram account the Page is linked to.
     */
    protected function scopeWarning(array $scopes): string
    {
        $missing = array_values(array_diff(['instagram_basic', 'pages_manage_metadata'], $scopes));

        return $missing === []
            ? ''
            : ' Note: '.implode(' and ', $missing).' not granted, so the linked account cannot be read back'
                .(in_array('pages_manage_metadata', $missing, true)
                    ? ' and "Verify webhook" cannot check the subscription — subscribe the Page in the Meta App Dashboard instead.'
                    : '.');
    }

    protected function connectedMessage(ChannelAccount $account, array $token): string
    {
        $handle = $this->resolveHandle($account);

        return $handle
            ? "Access token verified for @{$handle}."
            : 'Access token verified for the linked Page.';
    }

    /**
     * Best effort: instagram_basic usually allows reading the linked account,
     * but a failure here says nothing about whether messaging works.
     */
    private function resolveHandle(ChannelAccount $account): ?string
    {
        $response = $this->graph($account)->get($this->endpoint($account, 'me'), [
            'fields' => 'instagram_business_account{id,username}',
        ]);

        if ($response->failed()) {
            return null;
        }

        $instagram = (array) $response->json('instagram_business_account', []);

        if (($instagram['id'] ?? null) && (string) $instagram['id'] !== (string) $account->external_id) {
            return null;
        }

        return $instagram['username'] ?? null;
    }

    /**
     * Instagram delivers two different shapes to the same webhook: direct
     * messages under `messaging`, and comments on posts under `changes`.
     * A comment is a lead too, so it becomes a conversation as well.
     */
    public function parseInboundMessages(array $entry, ChannelAccount $account): array
    {
        return [
            ...parent::parseInboundMessages($entry, $account),
            ...$this->parseComments($entry, $account),
        ];
    }

    /**
     * @return InboundMessage[]
     */
    protected function parseComments(array $entry, ChannelAccount $account): array
    {
        $comments = [];

        foreach ((array) ($entry['changes'] ?? []) as $change) {
            if (($change['field'] ?? null) !== 'comments') {
                continue;
            }

            $value = (array) ($change['value'] ?? []);
            $fromId = data_get($value, 'from.id');
            $commentId = $value['id'] ?? null;

            // Our own replies to our own posts come back here too.
            if (! $fromId || ! $commentId || (string) $fromId === (string) $account->external_id) {
                continue;
            }

            $comments[] = new InboundMessage(
                externalId: (string) $commentId,
                senderId: (string) $fromId,
                senderName: data_get($value, 'from.username'),
                type: 'comment',
                body: $value['text'] ?? null,
                mediaPayload: [],
                sentAt: isset($value['timestamp']) ? Carbon::parse($value['timestamp'])->utc() : null,
                raw: $value,
                contactId: (string) $fromId,
                sourceCommentId: (string) $commentId,
            );
        }

        return $comments;
    }

    /**
     * The first reply to a comment must be addressed to the comment itself —
     * that is what turns a public comment into a private thread. Once the
     * thread exists, ordinary recipient addressing takes over.
     */
    public function send(ConversationMessage $message, ChannelAccount $account, string $recipientId, bool $outsideWindow = false): SendResult
    {
        $commentId = $this->pendingCommentId($message);

        if ($commentId === null) {
            return parent::send($message, $account, $recipientId, $outsideWindow);
        }

        $body = $this->buildBody($message, $account);

        if ($body === null) {
            return SendResult::failed('Media attachment could not be prepared.');
        }

        $response = $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/messages"), [
            'recipient' => ['comment_id' => $commentId],
            'message' => $body,
        ]);

        if ($response->failed()) {
            return SendResult::failed($this->errorMessage($response, 'Instagram rejected the private reply.'), $response->json());
        }

        return SendResult::sent($response->json('message_id'), $response->json());
    }

    /**
     * The comment this conversation started from, when we have not replied yet.
     */
    protected function pendingCommentId(ConversationMessage $message): ?string
    {
        $conversation = $message->conversation;

        if (! $conversation) {
            return null;
        }

        $alreadyReplied = $conversation->messages()
            ->where('direction', 'outbound')
            ->whereKeyNot($message->getKey())
            ->whereIn('status', ['sent', 'delivered', 'read'])
            ->exists();

        if ($alreadyReplied) {
            return null;
        }

        return $conversation->messages()
            ->where('direction', 'inbound')
            ->whereNotNull('source_comment_id')
            ->reorder('id', 'desc')
            ->value('source_comment_id');
    }

    protected function profileFields(): string
    {
        return 'name,username,profile_pic,follower_count,is_user_follow_business';
    }

    protected function profileFromResponse(array $data): ?ContactProfile
    {
        $profile = new ContactProfile(
            name: $data['name'] ?? null,
            username: isset($data['username']) ? '@'.ltrim((string) $data['username'], '@') : null,
            avatarUrl: $data['profile_pic'] ?? null,
        );

        return $profile->isEmpty() ? null : $profile;
    }

    /**
     * Instagram subscriptions are managed on the linked Facebook Page, which is
     * stored in `waba_id` — the account's "linked page" slot for this channel.
     * Without one, the professional account id is the best we can probe.
     */
    protected function subscriptionNode(ChannelAccount $account): string
    {
        return (string) ($account->waba_id ?: $account->external_id);
    }

    /**
     * Instagram has no template messages, so a template send degrades to the
     * already-rendered text body — but Instagram rejects empty bodies, and it
     * does not accept reply_to on every message type, so keep the body plain.
     */
    protected function buildBody(ConversationMessage $message, ChannelAccount $account): ?array
    {
        $body = parent::buildBody($message, $account);

        if ($body === null) {
            return null;
        }

        if (array_key_exists('text', $body) && trim((string) $body['text']) === '') {
            return null;
        }

        return $body;
    }

    /**
     * Story mentions and story replies arrive as ordinary attachments; naming
     * them explicitly keeps the transcript readable for agents.
     */
    protected function normaliseType(?string $attachmentType, array $message): string
    {
        if (isset($message['reply_to']['story'])) {
            return 'story_reply';
        }

        return match ($attachmentType) {
            'story_mention' => 'story_mention',
            'share' => 'share',
            'ig_reel' => 'video',
            default => parent::normaliseType($attachmentType, $message),
        };
    }

    protected function parseMessagingEvent(array $event, ChannelAccount $account): ?InboundMessage
    {
        $message = (array) ($event['message'] ?? []);

        // Instagram echoes the business account's own messages back with the
        // business id as sender; those are handled by the parent as outbound.
        $parsed = parent::parseMessagingEvent($event, $account);

        if (! $parsed) {
            return null;
        }

        // Deleted messages arrive as an empty message flagged is_deleted.
        if ($message['is_deleted'] ?? false) {
            return null;
        }

        // Unsupported message kinds (voice notes on some accounts, shares of
        // restricted media) come through with no text and no usable payload.
        if ($message['is_unsupported'] ?? false) {
            return new InboundMessage(
                externalId: $parsed->externalId,
                senderId: $parsed->senderId,
                senderName: $parsed->senderName,
                type: 'unsupported',
                body: 'Unsupported message type',
                mediaPayload: [],
                sentAt: $parsed->sentAt,
                raw: $parsed->raw,
                direction: $parsed->direction,
                contactId: $parsed->contactId,
                sourceCommentId: $parsed->sourceCommentId,
            );
        }

        return $parsed;
    }
}
