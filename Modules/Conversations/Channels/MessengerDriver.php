<?php

namespace Modules\Conversations\Channels;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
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
use Throwable;

/**
 * Facebook Messenger (Meta Send API).
 *
 * Webhooks arrive as entry[].messaging[] with entry.id holding the Page id,
 * and messages go to /{page_id}/messages with a {recipient, message} body.
 * Instagram Direct rides on the same platform, so InstagramDriver extends this
 * and only overrides where the two genuinely differ.
 */
class MessengerDriver extends AbstractMetaDriver
{
    public function channel(): Channel
    {
        return Channel::Messenger;
    }

    public function resolveAccount(array $payload): ?ChannelAccount
    {
        return $this->accountByExternalId(data_get($payload, 'entry.0.id'));
    }

    public function parseInboundMessages(array $entry, ChannelAccount $account): array
    {
        $messages = [];

        // `standby` carries messages for threads another app currently owns.
        // Agents still need to see them, so they are ingested the same way.
        foreach ([...(array) ($entry['messaging'] ?? []), ...(array) ($entry['standby'] ?? [])] as $event) {
            $parsed = $this->parseMessagingEvent($event, $account);

            if ($parsed) {
                $messages[] = $parsed;
            }
        }

        return $messages;
    }

    public function parseThreadOwnership(array $entry, ChannelAccount $account): array
    {
        $ownership = [];

        foreach ((array) ($entry['messaging'] ?? []) as $event) {
            $contactId = data_get($event, 'sender.id');

            if (! $contactId) {
                continue;
            }

            if (isset($event['pass_thread_control'])) {
                $newOwner = (string) data_get($event, 'pass_thread_control.new_owner_app_id');
                // Meta passes control back to us using the page-inbox app id.
                $ownership[$contactId] = $newOwner === (string) $this->appId($account) ? null : $newOwner;
            }

            if (isset($event['take_thread_control'])) {
                $ownership[$contactId] = (string) data_get($event, 'take_thread_control.previous_owner_app_id') === (string) $this->appId($account)
                    ? 'unknown'
                    : null;
            }
        }

        // A message arriving on `standby` proves someone else holds the thread.
        foreach ((array) ($entry['standby'] ?? []) as $event) {
            $contactId = data_get($event, 'sender.id');

            if ($contactId && ! array_key_exists($contactId, $ownership)) {
                $ownership[$contactId] = 'unknown';
            }
        }

        return $ownership;
    }

    public function parseDeliveryStatuses(array $entry, ChannelAccount $account): array
    {
        $statuses = [];

        foreach ((array) ($entry['messaging'] ?? []) as $event) {
            // Messenger reports delivery/read per batch of message ids rather
            // than per message, so one event can fan out to several statuses.
            foreach ((array) data_get($event, 'delivery.mids', []) as $mid) {
                $statuses[] = new DeliveryStatus(
                    externalMessageId: (string) $mid,
                    state: 'delivered',
                    occurredAt: $this->eventTime($event, 'delivery.watermark'),
                );
            }

            foreach ((array) data_get($event, 'read.mids', []) as $mid) {
                $statuses[] = new DeliveryStatus(
                    externalMessageId: (string) $mid,
                    state: 'read',
                    occurredAt: $this->eventTime($event, 'read.watermark'),
                );
            }
        }

        return $statuses;
    }

    public function parseReactions(array $entry, ChannelAccount $account): array
    {
        $reactions = [];

        foreach ((array) ($entry['messaging'] ?? []) as $event) {
            $reaction = (array) ($event['reaction'] ?? []);
            $mid = $reaction['mid'] ?? null;
            $senderId = data_get($event, 'sender.id');

            if (! $mid || ! $senderId) {
                continue;
            }

            $reactions[] = new MessageReaction(
                externalMessageId: (string) $mid,
                senderId: (string) $senderId,
                emoji: $reaction['emoji'] ?? null,
                removed: ($reaction['action'] ?? 'react') === 'unreact',
            );
        }

        return $reactions;
    }

    public function send(ConversationMessage $message, ChannelAccount $account, string $recipientId, bool $outsideWindow = false): SendResult
    {
        $body = $this->buildBody($message, $account);

        if ($body === null) {
            return SendResult::failed('Media attachment could not be prepared.');
        }

        $payload = [
            'recipient' => ['id' => $recipientId],
            'message' => $body,
            ...$this->messagingType($outsideWindow),
        ];

        $response = $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/messages"), $payload);

        if ($response->failed()) {
            return SendResult::failed(
                $this->errorMessage($response, $this->channel()->label() . ' rejected the message.'),
                $response->json()
            );
        }

        return SendResult::sent($response->json('message_id'), $response->json());
    }

    /**
     * Messenger has no media library — attachments are sent by public URL, so
     * there is nothing to pre-upload.
     */
    public function uploadMedia(ChannelAccount $account, ConversationMessageMedia $media): ?string
    {
        return null;
    }

    public function downloadMedia(ChannelAccount $account, array $mediaPayload): ?DownloadedMedia
    {
        $url = $mediaPayload['url'] ?? null;

        if (! $url) {
            return null;
        }

        // Attachment URLs are pre-signed by Meta, so no access token is sent.
        $file = Http::get($url);

        if ($file->failed()) {
            return null;
        }

        $mimeType = $this->normaliseMimeType($file->header('Content-Type'));

        return new DownloadedMedia(
            contents: $file->body(),
            fileName: $this->fileNameFor($url, $mimeType),
            mimeType: $mimeType,
        );
    }

    public function fetchProfile(ChannelAccount $account, string $externalId): ?ContactProfile
    {
        $response = $this->graph($account)->get($this->endpoint($account, $externalId), [
            'fields' => $this->profileFields(),
        ]);

        if ($response->failed()) {
            // A contact can withhold their profile; that is not an error worth
            // failing message ingestion over.
            return null;
        }

        return $this->profileFromResponse((array) $response->json());
    }

    public function markSeen(ChannelAccount $account, Conversation $conversation, ChannelContact $contact): void
    {
        try {
            $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/messages"), [
                'recipient' => ['id' => $contact->external_id],
                'sender_action' => 'mark_seen',
            ]);
        } catch (Throwable $exception) {
            Log::debug('Conversations: mark_seen failed', [
                'channel' => $this->channel()->value,
                'conversation_id' => $conversation->id,
                'message' => $exception->getMessage(),
            ]);
        }
    }

    public function sendTypingIndicator(ChannelAccount $account, ChannelContact $contact, bool $typing = true): void
    {
        $this->attemptSenderAction($account, [
            'recipient' => ['id' => $contact->external_id],
            'sender_action' => $typing ? 'typing_on' : 'typing_off',
        ], 'typing indicator');
    }

    public function takeThreadControl(ChannelAccount $account, ChannelContact $contact): bool
    {
        $response = $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/take_thread_control"), [
            'recipient' => ['id' => $contact->external_id],
            'metadata' => 'Claimed by the agent inbox',
        ]);

        return $response->successful() && (bool) $response->json('success', true);
    }

    public function supportsProfileSetup(): bool
    {
        return true;
    }

    public function pushProfileSetup(ChannelAccount $account, ChannelProfileConfig $config): array
    {
        $payload = $this->profilePayload($config);
        $endpoint = $this->endpoint($account, "{$account->external_id}/messenger_profile");

        // Fields cleared in our UI must be deleted at Meta, not just omitted.
        $removed = array_values(array_diff($this->profileFieldNames(), array_keys($payload)));

        if ($removed !== []) {
            $this->graph($account)->delete($endpoint, ['fields' => $removed]);
        }

        if ($payload === []) {
            return ['ok' => true, 'message' => 'Conversation entry points cleared.'];
        }

        $response = $this->graph($account)->post($endpoint, $payload);

        if ($response->failed()) {
            return ['ok' => false, 'message' => $this->errorMessage($response, 'Meta rejected the profile setup.')];
        }

        return ['ok' => true, 'message' => 'Conversation entry points published.'];
    }

    /**
     * Meta stores each entry point under its own profile field, so anything we
     * no longer configure has to be named explicitly when deleting.
     *
     * @return string[]
     */
    protected function profileFieldNames(): array
    {
        return ['greeting', 'ice_breakers', 'persistent_menu', 'get_started'];
    }

    /**
     * @return array<string, mixed>
     */
    protected function profilePayload(ChannelProfileConfig $config): array
    {
        $payload = [];

        if (filled($config->greeting)) {
            $payload['greeting'] = [['locale' => 'default', 'text' => $config->greeting]];
        }

        if ($config->iceBreakers !== []) {
            $payload['ice_breakers'] = [[
                'locale' => 'default',
                'call_to_actions' => array_map(fn (array $item): array => [
                    'question' => $item['question'],
                    'payload' => $item['payload'] ?? 'ICE_BREAKER_' . str($item['question'])->slug('_')->upper(),
                ], $config->iceBreakers),
            ]];
        }

        if ($config->persistentMenu !== []) {
            $payload['persistent_menu'] = [[
                'locale' => 'default',
                'composer_input_disabled' => false,
                'call_to_actions' => array_map(fn (array $item): array => filled($item['url'] ?? null)
                    ? ['type' => 'web_url', 'title' => $item['title'], 'url' => $item['url'], 'webview_height_ratio' => 'full']
                    : ['type' => 'postback', 'title' => $item['title'], 'payload' => $item['payload'] ?? 'MENU_' . str($item['title'])->slug('_')->upper()],
                    $config->persistentMenu),
            ]];
        }

        // A greeting is only ever shown alongside a Get Started button.
        if ($payload !== [] && filled($config->getStartedPayload)) {
            $payload['get_started'] = ['payload' => $config->getStartedPayload];
        }

        return $payload;
    }

    /**
     * The Meta app id behind this account's token, used to tell our own
     * handover events apart from another app's.
     */
    protected function appId(ChannelAccount $account): ?string
    {
        return $account->app_id ? (string) $account->app_id : null;
    }

    /**
     * A pages_messaging token can send and receive, but cannot read the Page
     * object at all — not even its own id. Inspecting the token itself is the
     * only check that works with the permissions messaging actually grants,
     * and it answers more besides: which Page, which scopes, and when it dies.
     */
    public function verifyConnection(ChannelAccount $account): array
    {
        if (blank($account->app_id) || blank($account->app_secret)) {
            return ['ok' => false, 'message' => 'Add the App ID and App Secret to this account so the access token can be checked.'];
        }

        $response = Http::get($this->endpoint($account, 'debug_token'), [
            'input_token' => $account->access_token,
            'access_token' => $account->app_id . '|' . $account->app_secret,
        ]);

        if ($response->failed()) {
            return ['ok' => false, 'message' => $this->connectionError($response)];
        }

        return $this->inspectToken($account, (array) $response->json('data', []));
    }

    /**
     * @param  array<string, mixed>  $token  Meta's debug_token payload.
     */
    protected function inspectToken(ChannelAccount $account, array $token): array
    {
        if (! ($token['is_valid'] ?? false)) {
            return ['ok' => false, 'message' => 'The access token is no longer valid. Generate a new Page access token.'];
        }

        if (($token['type'] ?? '') !== 'PAGE') {
            $type = strtolower((string) ($token['type'] ?? 'user'));

            return ['ok' => false, 'message' => "This is a {$type} access token. {$this->channel()->label()} needs the token generated for the Page itself."];
        }

        if ($mismatch = $this->identityMismatch($account, $token)) {
            return ['ok' => false, 'message' => $mismatch];
        }

        $scopes = (array) ($token['scopes'] ?? []);
        $missing = array_values(array_diff($this->requiredScopes(), $scopes));

        if ($missing !== []) {
            return [
                'ok' => false,
                'message' => 'The token is missing ' . implode(' and ', $missing) . '. Regenerate it with those permissions granted.',
            ];
        }

        return [
            'ok' => true,
            'message' => $this->connectedMessage($account, $token) . $this->scopeWarning($scopes) . $this->expiryWarning($token),
            'details' => $token,
        ];
    }

    /**
     * Pasting the token of a different Page is easy, and otherwise only shows
     * up much later as a failed send.
     */
    protected function identityMismatch(ChannelAccount $account, array $token): ?string
    {
        $profileId = (string) ($token['profile_id'] ?? '');

        if ($profileId === '' || $profileId === (string) $account->external_id) {
            return null;
        }

        return "This token belongs to Page {$profileId}, but the account is configured for {$account->external_id}. Generate the token for the Page you entered.";
    }

    protected function connectedMessage(ChannelAccount $account, array $token): string
    {
        return 'Access token verified for this Page.';
    }

    /**
     * Scopes needed before a single message can move. Anything beyond this is
     * reported as a warning, not a failure.
     *
     * @return string[]
     */
    protected function requiredScopes(): array
    {
        return ['pages_messaging'];
    }

    /**
     * Subscribing a Page to webhooks, and reading back what it is subscribed
     * to, both need pages_manage_metadata — but messaging works without it, so
     * this is a warning rather than a failed connection.
     */
    protected function scopeWarning(array $scopes): string
    {
        return in_array('pages_manage_metadata', $scopes, true)
            ? ''
            : ' Note: pages_manage_metadata is not granted, so "Verify webhook" cannot check the subscription — subscribe the Page in the Meta App Dashboard instead.';
    }

    protected function expiryWarning(array $token): string
    {
        $expiresAt = (int) ($token['expires_at'] ?? 0);

        if ($expiresAt === 0) {
            return '';
        }

        $expires = Carbon::createFromTimestamp($expiresAt);

        return $expires->isPast()
            ? ' The token has expired.'
            : ' It expires ' . $expires->diffForHumans() . ' — generate a long-lived token to avoid a silent outage.';
    }

    /**
     * Meta reports a missing permission and a deleted object with the same
     * code, so say which one is likely rather than passing the raw text on.
     */
    protected function connectionError(mixed $response): string
    {
        $message = $this->errorMessage($response, 'Could not check the access token.');

        // Meta reuses code 190 for a mismatched app, so match the more
        // specific case before falling back to "expired or revoked".
        if (str_contains($message, 'does not own')) {
            return 'The App ID and Secret on this account belong to a different app than the token. Use the app that generated the token.';
        }

        if ((int) data_get($response->json(), 'error.code') === 190) {
            return 'The access token has expired or been revoked. Generate a new Page access token.';
        }

        return $message;
    }

    public function verifyWebhookSubscription(ChannelAccount $account): array
    {
        $response = $this->graph($account)->get($this->endpoint($account, $this->subscriptionNode($account) . '/subscribed_apps'));

        if ($response->failed()) {
            return ['ok' => false, 'message' => $this->errorMessage($response, 'Webhook subscription check failed.')];
        }

        $apps = (array) $response->json('data', []);

        if ($apps === []) {
            return ['ok' => false, 'message' => 'No Meta app is subscribed to this Page. Subscribe the app in Meta App Dashboard → Messenger → Settings.'];
        }

        $missing = $this->missingWebhookFields($apps);

        if ($missing !== []) {
            return [
                'ok' => false,
                'message' => 'The app is subscribed but missing required fields: ' . implode(', ', $missing) . '.',
                'details' => $apps,
            ];
        }

        return ['ok' => true, 'message' => 'Webhook subscription verified.', 'details' => $apps];
    }

    /**
     * Page-level subscriptions are managed on the Page node itself.
     */
    protected function subscriptionNode(ChannelAccount $account): string
    {
        return (string) $account->external_id;
    }

    protected function profileFields(): string
    {
        return 'name,first_name,last_name,profile_pic';
    }

    protected function profileFromResponse(array $data): ?ContactProfile
    {
        $name = $data['name'] ?? trim(implode(' ', array_filter([
            $data['first_name'] ?? null,
            $data['last_name'] ?? null,
        ])));

        $profile = new ContactProfile(
            name: $name ?: null,
            username: null,
            avatarUrl: $data['profile_pic'] ?? null,
        );

        return $profile->isEmpty() ? null : $profile;
    }

    /**
     * Outside the 24-hour window a human agent may still answer for seven days
     * if the message is tagged, which is exactly the Inbox use case.
     *
     * @return array<string, string>
     */
    protected function messagingType(bool $outsideWindow): array
    {
        return $outsideWindow
            ? ['messaging_type' => 'MESSAGE_TAG', 'tag' => 'HUMAN_AGENT']
            : ['messaging_type' => 'RESPONSE'];
    }

    /**
     * @return array<string, mixed>|null
     */
    protected function buildBody(ConversationMessage $message, ChannelAccount $account): ?array
    {
        if (in_array($message->type, ['text', 'template'], true)) {
            $body = ['text' => (string) $message->body];

            if ($message->replyTo?->external_message_id) {
                $body['reply_to'] = ['mid' => $message->replyTo->external_message_id];
            }

            return $body;
        }

        $media = $message->media()->first();

        if (! $media) {
            return null;
        }

        $url = $this->publicMediaUrl($media);

        if (! $url) {
            return null;
        }

        return [
            'attachment' => [
                'type' => $this->attachmentType($message->type),
                'payload' => ['url' => $url, 'is_reusable' => true],
            ],
        ];
    }

    /**
     * Meta fetches attachments itself, so the URL has to be absolute and
     * publicly reachable — a relative /storage path would silently fail.
     */
    protected function publicMediaUrl(ConversationMessageMedia $media): ?string
    {
        $url = Storage::disk($media->disk)->url($media->file_path);

        if (! $url) {
            return null;
        }

        return str_starts_with($url, 'http://') || str_starts_with($url, 'https://')
            ? $url
            : url($url);
    }

    protected function parseMessagingEvent(array $event, ChannelAccount $account): ?InboundMessage
    {
        if (isset($event['postback'])) {
            return $this->parsePostback($event);
        }

        $message = (array) ($event['message'] ?? []);

        if ($message === []) {
            return null;
        }

        $senderId = data_get($event, 'sender.id');
        $recipientId = data_get($event, 'recipient.id');

        if (! $senderId) {
            return null;
        }

        // An echo is a message an agent sent from the native Page inbox; it
        // belongs in the timeline as outbound, addressed to the recipient.
        $isEcho = (bool) ($message['is_echo'] ?? false);
        $contactId = $isEcho ? $recipientId : $senderId;

        if (! $contactId) {
            return null;
        }

        $attachment = (array) ($message['attachments'][0] ?? []);
        $type = $this->normaliseType($attachment['type'] ?? null, $message);

        return new InboundMessage(
            externalId: $message['mid'] ?? null,
            senderId: (string) $senderId,
            senderName: null, // Resolved separately through the profile API.
            type: $type,
            body: $message['text'] ?? null,
            mediaPayload: $this->mediaPayloadFrom($attachment),
            sentAt: isset($event['timestamp']) ? $this->fromMilliseconds($event['timestamp']) : null,
            raw: $event,
            senderPhone: null,
            replyToExternalId: data_get($message, 'reply_to.mid'),
            direction: $isEcho ? 'outbound' : 'inbound',
            contactId: (string) $contactId,
        );
    }

    /**
     * A postback is a button tap. It carries no text of its own, so the button
     * title is used as the body to keep the transcript readable.
     */
    protected function parsePostback(array $event): ?InboundMessage
    {
        $senderId = data_get($event, 'sender.id');

        if (! $senderId) {
            return null;
        }

        return new InboundMessage(
            externalId: data_get($event, 'postback.mid'),
            senderId: (string) $senderId,
            senderName: null,
            type: 'postback',
            body: data_get($event, 'postback.title') ?: data_get($event, 'postback.payload'),
            mediaPayload: [],
            sentAt: isset($event['timestamp']) ? $this->fromMilliseconds($event['timestamp']) : null,
            raw: $event,
            contactId: (string) $senderId,
        );
    }

    /**
     * @return array<string, mixed>
     */
    protected function mediaPayloadFrom(array $attachment): array
    {
        if ($attachment === []) {
            return [];
        }

        return array_filter([
            'url' => data_get($attachment, 'payload.url'),
            'type' => $attachment['type'] ?? null,
            'sticker_id' => data_get($attachment, 'payload.sticker_id'),
        ], fn ($value): bool => $value !== null);
    }

    protected function attachmentType(string $messageType): string
    {
        return match ($messageType) {
            'image', 'sticker' => 'image',
            'audio' => 'audio',
            'video' => 'video',
            default => 'file',
        };
    }

    protected function normaliseType(?string $attachmentType, array $message): string
    {
        if ($attachmentType === null) {
            return isset($message['text']) ? 'text' : 'unsupported';
        }

        return match ($attachmentType) {
            'image' => 'image',
            'audio' => 'audio',
            'video' => 'video',
            'file' => 'document',
            default => $attachmentType,
        };
    }

    /**
     * Which of the channel's required webhook fields the subscription is
     * missing. Meta only reports fields when the token can see them, so an
     * empty field list is treated as "cannot tell" rather than "missing".
     *
     * @return string[]
     */
    protected function missingWebhookFields(array $apps): array
    {
        $subscribed = collect($apps)
            ->flatMap(fn (array $app): array => (array) ($app['subscribed_fields'] ?? []))
            ->unique();

        if ($subscribed->isEmpty()) {
            return [];
        }

        return array_values(array_diff(['messages'], $subscribed->all()));
    }

    protected function fromMilliseconds(int|string $timestamp): Carbon
    {
        return Carbon::createFromTimestampMs((int) $timestamp);
    }

    private function eventTime(array $event, string $watermarkKey): Carbon
    {
        $watermark = data_get($event, $watermarkKey) ?? ($event['timestamp'] ?? null);

        return $watermark ? $this->fromMilliseconds($watermark) : now();
    }

    private function normaliseMimeType(?string $header): ?string
    {
        return $header ? trim(explode(';', $header)[0]) : null;
    }

    private function fileNameFor(string $url, ?string $mimeType): string
    {
        $name = pathinfo((string) parse_url($url, PHP_URL_PATH), PATHINFO_BASENAME);

        if ($name !== '' && str_contains($name, '.')) {
            return $name;
        }

        $extension = str(explode('/', (string) $mimeType)[1] ?? 'bin')->before(';');

        return uniqid('attachment_') . '.' . $extension;
    }
}
