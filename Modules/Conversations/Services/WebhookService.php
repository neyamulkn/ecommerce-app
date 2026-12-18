<?php

namespace Modules\Conversations\Services;

use App\Models\InstalledPackage;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Channels\Data\DeliveryStatus;
use Modules\Conversations\Channels\Data\InboundMessage;
use Modules\Conversations\Channels\Data\MessageReaction;
use Modules\Conversations\Contracts\ChannelDriver;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Events\ConversationUpdated;
use Modules\Conversations\Events\MessageReceived;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Models\ConversationMessageMedia;
use Throwable;

/**
 * Turns a channel webhook payload into conversations, contacts and messages.
 *
 * Everything channel-specific — payload shape, signatures, media fetching —
 * lives behind the ChannelDriver for the channel the webhook arrived on.
 */
class WebhookService
{
    public function __construct(
        private readonly ContactService $contacts,
        private readonly ConversationService $conversations,
        private readonly CrmLinkService $crm,
        private readonly AutomationService $automations,
        private readonly AssignmentService $assignments,
        private readonly OperationalNotificationService $notifications,
        private readonly ChannelManager $channels,
        private readonly ConversationInboxBridge $inbox,
    ) {}

    public function verifyChallenge(array $query): ?string
    {
        $mode = $query['hub_mode'] ?? null;
        $token = $query['hub_verify_token'] ?? null;
        $challenge = $query['hub_challenge'] ?? null;

        if ($mode !== 'subscribe' || ! $token || ! $challenge) {
            return null;
        }

        $settings = $this->settings();
        $expected = (string) data_get($settings, 'security.webhook_verify_token', '');

        return $expected !== '' && hash_equals($expected, (string) $token) ? (string) $challenge : null;
    }

    public function driverFor(Channel|string $channel): ChannelDriver
    {
        return $this->channels->driver($channel);
    }

    public function verifySignature(string $rawBody, ?string $signatureHeader, ChannelAccount $account): bool
    {
        return $this->channels->forAccount($account)->verifySignature($rawBody, $signatureHeader, $account);
    }

    public function resolveAccount(array $payload, Channel|string $channel = Channel::WhatsApp): ?ChannelAccount
    {
        return $this->channels->driver($channel)->resolveAccount($payload);
    }

    public function handleEntry(array $entry, ChannelAccount $account): void
    {
        if (! (bool) data_get($this->settings(), 'general.enabled', true)) {
            return;
        }

        $driver = $this->channels->forAccount($account);

        foreach ($driver->parseInboundMessages($entry, $account) as $inbound) {
            $this->ingestInboundMessage($inbound, $account, $driver);
        }

        // Ownership is applied after ingestion: the very first message on a
        // thread creates the contact, and there is nothing to flag before it.
        $this->applyThreadOwnership($driver->parseThreadOwnership($entry, $account), $account);

        foreach ($driver->parseDeliveryStatuses($entry, $account) as $status) {
            $this->ingestStatusUpdate($status);
        }

        foreach ($driver->parseReactions($entry, $account) as $reaction) {
            $this->ingestReaction($reaction);
        }
    }

    /**
     * Ingest one already-normalised message through the same pipeline a real
     * webhook uses — contacts, inbox mirror, window, automations, assignment,
     * CRM and notifications. Used by the sample conversation importer.
     */
    public function ingest(InboundMessage $inbound, ChannelAccount $account): void
    {
        $this->ingestInboundMessage($inbound, $account, $this->channels->forAccount($account));
    }

    private function ingestInboundMessage(InboundMessage $inbound, ChannelAccount $account, ChannelDriver $driver): void
    {
        if ($inbound->externalId && ConversationMessage::query()->where('external_message_id', $inbound->externalId)->exists()) {
            return;
        }

        $settings = $this->settings();
        $inbox = (array) data_get($settings, 'inbox', []);

        if ($inbound->type === 'comment' && ! ($inbox['capture_instagram_comments'] ?? true)) {
            return;
        }

        $contactExternalId = $inbound->conversationContactId();
        $contact = $this->contacts->findByExternalId($account, $contactExternalId);

        if (! $contact && ! ($inbox['auto_create_contact'] ?? true)) {
            return;
        }

        $contact ??= $this->contacts->findOrCreateByExternalId($account, $contactExternalId, $inbound->senderName, $inbound->senderPhone);
        $contact = $this->contacts->refreshIdentity($contact, $inbound->senderName, $inbound->senderPhone);
        $contact = $this->syncContactProfile($contact, $account, $driver, (bool) ($inbox['sync_contact_profile'] ?? true));
        $contact = $this->crm->syncExistingLinks($contact);
        $conversation = $this->conversations->findOrOpenForContact(
            $contact,
            $account,
            (bool) ($inbox['auto_create_conversation'] ?? true),
            (bool) ($inbox['reopen_closed_conversation'] ?? true),
        );

        if (! $conversation) {
            return;
        }

        $isNewConversation = $conversation->wasRecentlyCreated;
        $isFirstContactMessage = ! ConversationMessage::query()
            ->whereHas('conversation', fn ($query) => $query->where('contact_id', $contact->id))
            ->exists();

        $messageAttributes = [
            'conversation_id' => $conversation->id,
            'account_id' => $account->id,
            'channel' => $account->channel,
            'direction' => $inbound->direction,
            'type' => $inbound->type,
            'body' => $inbound->body,
            'status' => 'delivered',
            'raw_payload' => $inbound->raw,
            'reply_to_message_id' => $this->resolveReplyTarget($inbound),
            'source_comment_id' => $inbound->sourceCommentId,
            ...($inbound->isEcho() ? ['sent_at' => $inbound->sentAt ?? now()] : []),
        ];

        $record = $inbound->externalId
            ? ConversationMessage::firstOrCreate(['external_message_id' => $inbound->externalId], $messageAttributes)
            : ConversationMessage::create($messageAttributes);

        if ($inbound->externalId && ! $record->wasRecentlyCreated) {
            return;
        }

        if ($inbound->hasMedia()) {
            $this->storeInboundMedia($driver, $account, $record, $inbound);
        }

        $this->inbox->mirror($conversation->refresh(), $record->refresh());

        $occurredAt = $inbound->sentAt ?? now();

        // An echo is our own reply arriving from the native Meta inbox: it
        // answers the customer rather than waiting on one, so it must not
        // raise the unread badge or re-open the customer service window.
        if ($inbound->isEcho()) {
            $conversation->update([
                'status' => 'pending',
                'last_message_at' => $occurredAt,
                'last_message_preview' => mb_substr($inbound->preview(), 0, 120),
            ]);

            event(new ConversationUpdated($conversation->refresh(), 'agent_replied_externally'));

            return;
        }

        $conversation->update([
            'status' => 'open',
            'last_message_at' => $occurredAt,
            'last_message_preview' => mb_substr($inbound->preview(), 0, 120),
            'unread_count' => $conversation->unread_count + 1,
        ]);

        $this->conversations->recomputeWindow($conversation, $occurredAt);
        $contact->update(['last_message_at' => $occurredAt]);

        $this->automations->runForInbound($conversation->refresh(), $record->refresh(), $isNewConversation);
        $this->applyInboxRules($contact->refresh(), $conversation->refresh());
        $this->crm->syncMessageActivity($contact->refresh(), $record->refresh(), $isFirstContactMessage);

        $conversation = $conversation->refresh()->loadMissing(['contact', 'assignedTeam']);
        if (! $conversation->assigned_to) {
            $this->notifications->unassignedMessage($conversation);
        } elseif (! $isNewConversation) {
            $this->notifications->customerReplied($conversation);
        }

        event(new MessageReceived($record->refresh()));
    }

    private function settings(): array
    {
        return InstalledPackage::query()->where('slug', 'conversations')->value('settings') ?? [];
    }

    /**
     * Record which app currently owns each thread, so the Inbox can tell an
     * agent why a reply would not be delivered.
     *
     * @param  array<string, string|null>  $ownership
     */
    private function applyThreadOwnership(array $ownership, ChannelAccount $account): void
    {
        foreach ($ownership as $contactExternalId => $ownerAppId) {
            $contact = $this->contacts->findByExternalId($account, (string) $contactExternalId);

            if (! $contact) {
                continue;
            }

            Conversation::query()
                ->where('contact_id', $contact->id)
                ->where('account_id', $account->id)
                ->update(['thread_owner_app_id' => $ownerAppId]);
        }
    }

    /**
     * Messenger and Instagram identify contacts by an opaque id, so the name
     * and avatar have to be fetched once from the profile API. WhatsApp
     * returns null here because it sends the name with the message.
     */
    private function syncContactProfile(
        ChannelContact $contact,
        ChannelAccount $account,
        ChannelDriver $driver,
        bool $enabled,
    ): ChannelContact {
        if (! $enabled || ! $account->channelEnum()->supportsProfileLookup()) {
            return $contact;
        }

        // Re-fetch only when we have nothing, or the cached copy is a week old.
        $hasIdentity = filled($contact->name) || filled($contact->username);
        $isStale = $contact->profile_synced_at === null || $contact->profile_synced_at->lt(now()->subWeek());

        if ($hasIdentity && ! $isStale) {
            return $contact;
        }

        try {
            $profile = $driver->fetchProfile($account, (string) $contact->external_id);
        } catch (Throwable $exception) {
            Log::debug('Conversations: profile lookup failed', [
                'channel' => $account->channel,
                'contact_id' => $contact->id,
                'message' => $exception->getMessage(),
            ]);

            return $contact;
        }

        $contact->update([
            ...($profile?->toContactAttributes() ?? []),
            ...($profile?->username ? ['username' => $profile->username] : []),
            'profile_synced_at' => now(),
        ]);

        return $contact->refresh();
    }

    /**
     * Link a reply to the message it answers, when we already stored that one.
     */
    private function resolveReplyTarget(InboundMessage $inbound): ?int
    {
        if (! $inbound->replyToExternalId) {
            return null;
        }

        return ConversationMessage::query()
            ->where('external_message_id', $inbound->replyToExternalId)
            ->value('id');
    }

    private function ingestReaction(MessageReaction $reaction): void
    {
        $message = ConversationMessage::query()
            ->where('external_message_id', $reaction->externalMessageId)
            ->first();

        if (! $message) {
            return;
        }

        $message->update([
            'reaction' => $reaction->removed ? null : $reaction->emoji,
            'reacted_at' => $reaction->removed ? null : now(),
        ]);

        if ($message->conversation) {
            event(new ConversationUpdated($message->conversation->refresh(), 'reaction'));
        }
    }

    private function applyInboxRules(ChannelContact $contact, Conversation $conversation): void
    {
        $settings = $this->settings();
        $assignment = (array) data_get($settings, 'assignment', []);

        if (! $conversation->assigned_to && ! $conversation->assigned_team_id) {
            $mode = $assignment['mode'] ?? 'manual';
            $teamId = $assignment['default_team_id'] ?? null;

            if ($teamId && in_array($mode, ['round_robin', 'least_busy'], true)) {
                $conversation = $this->assignments->assignAutomatically($conversation, (int) $teamId, $mode);
            }
        }

        $crm = (array) data_get($settings, 'crm', []);
        if (($crm['enabled'] ?? false) && ($crm['auto_create_lead'] ?? false) && ! $contact->crm_lead_id && $this->crm->isCrmEnabled()) {
            try {
                $lead = $this->crm->convertToLead($contact, $conversation->assigned_to, (bool) ($crm['duplicate_check'] ?? true));
                if ($lead['was_created'] ?? false) {
                    $this->notifications->leadCreated($conversation->refresh()->loadMissing(['contact', 'assignedTeam']), $lead);
                }
            } catch (\RuntimeException) {
                // Incoming message processing must continue even when CRM linking is unavailable.
            }
        }
    }

    private function ingestStatusUpdate(DeliveryStatus $status): void
    {
        $message = ConversationMessage::query()
            ->where('external_message_id', $status->externalMessageId)
            ->first();

        if (! $message) {
            return;
        }

        $updates = match ($status->state) {
            'delivered' => ['status' => 'delivered', 'delivered_at' => $status->occurredAt],
            'read' => ['status' => 'read', 'read_at' => $status->occurredAt],
            'failed' => ['status' => 'failed', 'failed_at' => $status->occurredAt, 'error_message' => $status->error],
            'sent' => ['status' => 'sent', 'sent_at' => $status->occurredAt],
            default => null,
        };

        if ($updates === null) {
            return;
        }

        $wasFailed = $message->status === 'failed';
        $message->update($updates);
        $this->inbox->syncDelivery($message->refresh());

        if ($status->state === 'failed' && ! $wasFailed) {
            $this->notifications->deliveryFailed($message->refresh());
        }
    }

    private function storeInboundMedia(
        ChannelDriver $driver,
        ChannelAccount $account,
        ConversationMessage $message,
        InboundMessage $inbound,
    ): void {
        $media = $driver->downloadMedia($account, $inbound->mediaPayload);

        if (! $media) {
            return;
        }

        $path = 'conversations/inbound/'.$media->fileName;

        Storage::disk('public')->put($path, $media->contents);

        ConversationMessageMedia::create([
            'message_id' => $message->id,
            'meta_media_id' => $media->externalMediaId,
            'disk' => 'public',
            'file_path' => $path,
            'file_name' => $media->fileName,
            'mime_type' => $media->mimeType,
            'size' => strlen($media->contents),
            'caption' => $media->caption ?? $inbound->body,
        ]);
    }
}
