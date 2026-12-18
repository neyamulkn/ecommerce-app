<?php

namespace Modules\Conversations\Channels;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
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
use Throwable;

/**
 * WhatsApp Cloud API.
 *
 * Webhooks arrive as entry[].changes[].value with metadata.phone_number_id
 * identifying the account, and messages are sent to /{phone_number_id}/messages.
 */
class WhatsAppDriver extends AbstractMetaDriver
{
    public function channel(): Channel
    {
        return Channel::WhatsApp;
    }

    public function resolveAccount(array $payload): ?ChannelAccount
    {
        return $this->accountByExternalId(
            data_get($payload, 'entry.0.changes.0.value.metadata.phone_number_id')
        );
    }

    public function parseInboundMessages(array $entry, ChannelAccount $account): array
    {
        $messages = [];

        foreach ((array) ($entry['changes'] ?? []) as $change) {
            $value = (array) ($change['value'] ?? []);
            $contacts = (array) ($value['contacts'] ?? []);

            foreach ((array) ($value['messages'] ?? []) as $message) {
                $from = $message['from'] ?? null;

                if (! $from) {
                    continue;
                }

                $type = $message['type'] ?? 'text';

                if ($type === 'reaction') {
                    continue;
                }

                $messages[] = new InboundMessage(
                    externalId: $message['id'] ?? null,
                    senderId: (string) $from,
                    senderName: collect($contacts)->firstWhere('wa_id', $from)['profile']['name'] ?? null,
                    type: $type,
                    body: $message['text']['body'] ?? ($message[$type]['caption'] ?? null),
                    mediaPayload: (array) ($message[$type] ?? []),
                    sentAt: isset($message['timestamp']) ? now()->setTimestamp((int) $message['timestamp']) : null,
                    raw: $message,
                    // On WhatsApp the sender id is the phone number in E.164 without '+'.
                    senderPhone: (string) $from,
                    replyToExternalId: data_get($message, 'context.id'),
                );
            }
        }

        return $messages;
    }

    public function parseDeliveryStatuses(array $entry, ChannelAccount $account): array
    {
        $statuses = [];

        foreach ((array) ($entry['changes'] ?? []) as $change) {
            foreach ((array) data_get($change, 'value.statuses', []) as $status) {
                $id = $status['id'] ?? null;
                $state = $status['status'] ?? null;

                if (! $id || ! in_array($state, ['sent', 'delivered', 'read', 'failed'], true)) {
                    continue;
                }

                $statuses[] = new DeliveryStatus(
                    externalMessageId: (string) $id,
                    state: $state,
                    occurredAt: isset($status['timestamp']) ? now()->setTimestamp((int) $status['timestamp']) : now(),
                    error: data_get($status, 'errors.0.title'),
                );
            }
        }

        return $statuses;
    }

    public function parseReactions(array $entry, ChannelAccount $account): array
    {
        $reactions = [];

        foreach ((array) ($entry['changes'] ?? []) as $change) {
            foreach ((array) data_get($change, 'value.messages', []) as $message) {
                if (($message['type'] ?? null) !== 'reaction') {
                    continue;
                }

                $target = data_get($message, 'reaction.message_id');
                $sender = $message['from'] ?? null;

                if (! $target || ! $sender) {
                    continue;
                }

                $emoji = data_get($message, 'reaction.emoji');

                $reactions[] = new MessageReaction(
                    externalMessageId: (string) $target,
                    senderId: (string) $sender,
                    emoji: $emoji,
                    // WhatsApp signals removal by sending an empty emoji.
                    removed: blank($emoji),
                );
            }
        }

        return $reactions;
    }

    /**
     * WhatsApp sends the customer's profile name inside the webhook itself, so
     * there is no profile endpoint to call.
     */
    public function fetchProfile(ChannelAccount $account, string $externalId): ?ContactProfile
    {
        return null;
    }

    public function markSeen(ChannelAccount $account, Conversation $conversation, ChannelContact $contact): void
    {
        // Cloud API marks one specific message read, which also clears every
        // earlier one in the thread.
        // The relation sorts oldest-first, so the ordering has to be reset
        // before asking for the newest inbound message.
        $lastInbound = $conversation->messages()
            ->where('direction', 'inbound')
            ->whereNotNull('external_message_id')
            ->reorder('id', 'desc')
            ->value('external_message_id');

        if (! $lastInbound) {
            return;
        }

        try {
            $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/messages"), [
                'messaging_product' => 'whatsapp',
                'status' => 'read',
                'message_id' => $lastInbound,
            ]);
        } catch (Throwable $exception) {
            Log::debug('Conversations: WhatsApp read receipt failed', [
                'conversation_id' => $conversation->id,
                'message' => $exception->getMessage(),
            ]);
        }
    }

    /**
     * Cloud API attaches the typing bubble to a read receipt for a specific
     * inbound message, so there is nothing to send until the customer writes.
     */
    public function sendTypingIndicator(ChannelAccount $account, ChannelContact $contact, bool $typing = true): void
    {
        if (! $typing) {
            return;
        }

        $lastInbound = $this->lastInboundExternalId($contact);

        if (! $lastInbound) {
            return;
        }

        $this->attemptSenderAction($account, [
            'messaging_product' => 'whatsapp',
            'status' => 'read',
            'message_id' => $lastInbound,
            'typing_indicator' => ['type' => 'text'],
        ], 'typing indicator');
    }

    /**
     * The common failure is an expired token rather than a broken number, and
     * Meta's wording for it ("the user logged out") sends people looking in
     * the wrong place entirely.
     */
    private function connectionError(mixed $response, ChannelAccount $account): string
    {
        $message = $this->errorMessage($response, 'Connection failed.');
        $code = (int) data_get($response->json(), 'error.code');

        if ($code === 190 || str_contains($message, 'session is invalid') || str_contains($message, 'Session has expired')) {
            return $this->tokenExpiredMessage($account);
        }

        if (str_contains($message, 'does not exist') && ! $account->external_id) {
            return 'No Phone Number ID is configured on this account.';
        }

        return $message;
    }

    /**
     * A temporary token from the API Setup panel lasts around a day, which is
     * long enough to look like it works and short enough to fail unnoticed.
     */
    private function tokenExpiredMessage(ChannelAccount $account): string
    {
        $expiry = $this->tokenExpiry($account);

        return 'The access token has expired'
            .($expiry ? ' ('.$expiry->diffForHumans().')' : '')
            .'. Temporary tokens last about 24 hours — generate a permanent System User token instead.';
    }

    private function tokenExpiry(ChannelAccount $account): ?Carbon
    {
        if (blank($account->app_id) || blank($account->app_secret)) {
            return null;
        }

        $response = Http::get($this->endpoint($account, 'debug_token'), [
            'input_token' => $account->access_token,
            'access_token' => $account->app_id.'|'.$account->app_secret,
        ]);

        $expiresAt = (int) $response->json('data.expires_at', 0);

        return $expiresAt > 0 ? Carbon::createFromTimestamp($expiresAt) : null;
    }

    public function verifyWebhookSubscription(ChannelAccount $account): array
    {
        if (! $account->waba_id) {
            return ['ok' => false, 'message' => 'This account has no WhatsApp Business Account ID configured.'];
        }

        $response = $this->graph($account)->get($this->endpoint($account, "{$account->waba_id}/subscribed_apps"));

        if ($response->failed()) {
            return ['ok' => false, 'message' => $this->connectionError($response, $account)];
        }

        if (empty($response->json('data'))) {
            return ['ok' => false, 'message' => 'No Meta app is subscribed to this WhatsApp Business Account.'];
        }

        return ['ok' => true, 'message' => 'Webhook subscription verified.', 'details' => $response->json('data')];
    }

    public function send(ConversationMessage $message, ChannelAccount $account, string $recipientId, bool $outsideWindow = false): SendResult
    {
        $payload = $this->buildPayload($message, $account, $recipientId);

        if ($payload === null) {
            return SendResult::failed('Media attachment could not be prepared.');
        }

        $response = $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/messages"), $payload);

        if ($response->failed()) {
            return SendResult::failed($this->errorMessage($response, 'WhatsApp rejected the message.'), $response->json());
        }

        return SendResult::sent(data_get($response->json(), 'messages.0.id'), $response->json());
    }

    public function uploadMedia(ChannelAccount $account, ConversationMessageMedia $media): ?string
    {
        $response = $this->graph($account)
            ->attach(
                'file',
                Storage::disk($media->disk)->get($media->file_path),
                $media->file_name ?: 'file',
                ['Content-Type' => $media->mime_type]
            )
            ->post($this->endpoint($account, "{$account->external_id}/media"), ['messaging_product' => 'whatsapp']);

        if ($response->failed()) {
            return null;
        }

        $mediaId = $response->json('id');

        if ($mediaId) {
            $media->update(['meta_media_id' => $mediaId]);
        }

        return $mediaId;
    }

    public function downloadMedia(ChannelAccount $account, array $mediaPayload): ?DownloadedMedia
    {
        $mediaId = $mediaPayload['id'] ?? null;

        if (! $mediaId) {
            return null;
        }

        // Cloud API hands out a short-lived, token-protected URL in two steps.
        $lookup = $this->graph($account)->get($this->endpoint($account, (string) $mediaId));

        if ($lookup->failed() || ! $lookup->json('url')) {
            return null;
        }

        $file = $this->graph($account)->get((string) $lookup->json('url'));

        if ($file->failed()) {
            return null;
        }

        $mimeType = $lookup->json('mime_type') ?? ($mediaPayload['mime_type'] ?? null);

        return new DownloadedMedia(
            contents: $file->body(),
            fileName: $mediaId.'.'.$this->extensionFor($mimeType),
            mimeType: $mimeType,
            externalMediaId: (string) $mediaId,
            caption: $mediaPayload['caption'] ?? null,
        );
    }

    public function verifyConnection(ChannelAccount $account): array
    {
        $response = $this->graph($account)->get($this->endpoint($account, (string) $account->external_id), [
            'fields' => 'verified_name,display_phone_number,quality_rating',
        ]);

        if ($response->failed()) {
            return ['ok' => false, 'message' => $this->connectionError($response, $account)];
        }

        $name = $response->json('verified_name');

        return [
            'ok' => true,
            'message' => $name ? "Connected to {$name}." : 'Connection verified.',
            'details' => $response->json(),
            'display_phone_number' => $response->json('display_phone_number'),
        ];
    }

    private function lastInboundExternalId(ChannelContact $contact): ?string
    {
        return ConversationMessage::query()
            ->whereIn('conversation_id', $contact->conversations()->select('id'))
            ->where('direction', 'inbound')
            ->whereNotNull('external_message_id')
            ->reorder('id', 'desc')
            ->value('external_message_id');
    }

    private function buildPayload(ConversationMessage $message, ChannelAccount $account, string $to): ?array
    {
        if ($message->type === 'text') {
            $payload = [
                'messaging_product' => 'whatsapp',
                'to' => $to,
                'type' => 'text',
                'text' => ['preview_url' => false, 'body' => (string) $message->body],
            ];

            if ($message->replyTo?->external_message_id) {
                $payload['context'] = ['message_id' => $message->replyTo->external_message_id];
            }

            return $payload;
        }

        if ($message->type === 'template') {
            $payload = [
                'messaging_product' => 'whatsapp',
                'to' => $to,
                'type' => 'template',
                'template' => [
                    'name' => $message->template_name,
                    'language' => ['code' => data_get($message->template_payload, 'language', 'en_US')],
                ],
            ];

            $parameters = (array) data_get($message->template_payload, 'parameters', []);
            $format = (string) data_get($message->template_payload, 'parameter_format', 'positional');

            if ($parameters !== []) {
                $payload['template']['components'] = [[
                    'type' => 'body',
                    'parameters' => collect($parameters)
                        ->map(fn (mixed $value, int|string $key): array => [
                            'type' => 'text',
                            ...($format === 'named' ? ['parameter_name' => (string) $key] : []),
                            'text' => (string) $value,
                        ])
                        ->values()
                        ->all(),
                ]];
                if (data_get($message->template_payload, 'category') === 'authentication') {
                    $code = (string) collect($parameters)->first();
                    $payload['template']['components'][] = [
                        'type' => 'button',
                        'sub_type' => 'url',
                        'index' => '0',
                        'parameters' => [['type' => 'text', 'text' => $code]],
                    ];
                }
            }

            return $payload;
        }

        $media = $message->media()->first();

        if (! $media) {
            return null;
        }

        $mediaId = $this->uploadMedia($account, $media);

        if (! $mediaId) {
            return null;
        }

        $type = in_array($message->type, ['image', 'document', 'audio', 'video'], true) ? $message->type : 'document';
        $mediaPayload = ['id' => $mediaId];

        if ($message->body && in_array($type, ['image', 'document', 'video'], true)) {
            $mediaPayload['caption'] = $message->body;
        }

        return [
            'messaging_product' => 'whatsapp',
            'to' => $to,
            'type' => $type,
            $type => $mediaPayload,
        ];
    }

    private function extensionFor(?string $mimeType): string
    {
        return (string) str(explode('/', (string) $mimeType)[1] ?? 'bin')->before(';');
    }
}
