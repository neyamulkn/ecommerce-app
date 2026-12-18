<?php

namespace Modules\Conversations\Services;

use App\Models\InstalledPackage;
use App\Services\Queue\QueueDispatchService;
use App\Services\WhatsAppTemplateParameterService;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Events\ConversationUpdated;
use Modules\Conversations\Jobs\SendMessageJob;
use Modules\Conversations\Models\ChannelTemplate;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Models\ConversationMessageMedia;
use RuntimeException;

class MessageService
{
    public function __construct(
        private readonly OperationalNotificationService $notifications,
        private readonly CrmLinkService $crm,
        private readonly ChannelManager $channels,
        private readonly ConversationInboxBridge $inbox,
        private readonly WhatsAppTemplateParameterService $templateParameters,
    ) {}

    public function sendText(Conversation $conversation, string $body, ?int $sentByUserId = null, ?int $replyToMessageId = null, ?int $inboxMessageId = null): ConversationMessage
    {
        $this->guardWindow($conversation);

        $message = ConversationMessage::create([
            'inbox_message_id' => $inboxMessageId,
            'conversation_id' => $conversation->id,
            'account_id' => $conversation->account_id,
            'channel' => $conversation->channel,
            'direction' => 'outbound',
            'type' => 'text',
            'body' => $body,
            'status' => 'pending',
            'sent_by' => $sentByUserId,
            'reply_to_message_id' => $replyToMessageId,
        ]);

        $this->touchConversationOnOutbound($conversation, $body, $sentByUserId !== null);
        $this->inbox->mirror($conversation->refresh(), $message->refresh());
        $this->crm->syncMessageActivity($conversation->contact, $message);

        $this->queueMessage($message);

        return $message;
    }

    public function sendMedia(Conversation $conversation, UploadedFile $file, string $type, ?string $caption = null, ?int $sentByUserId = null, ?int $inboxMessageId = null): ConversationMessage
    {
        $this->guardWindow($conversation);

        $disk = (string) config('conversations.messages.storage_disk', 'public');
        $path = $file->store('conversations/outbound', $disk);

        $message = ConversationMessage::create([
            'inbox_message_id' => $inboxMessageId,
            'conversation_id' => $conversation->id,
            'account_id' => $conversation->account_id,
            'channel' => $conversation->channel,
            'direction' => 'outbound',
            'type' => $type,
            'body' => $caption,
            'status' => 'pending',
            'sent_by' => $sentByUserId,
        ]);

        ConversationMessageMedia::create([
            'message_id' => $message->id,
            'disk' => $disk,
            'file_path' => $path,
            'file_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getClientMimeType(),
            'size' => $file->getSize(),
            'caption' => $caption,
        ]);

        $this->touchConversationOnOutbound($conversation, $caption ?: ucfirst($type), $sentByUserId !== null);
        $this->inbox->mirror($conversation->refresh(), $message->refresh());
        $this->crm->syncMessageActivity($conversation->contact, $message);

        $this->queueMessage($message);

        return $message;
    }

    public function sendTemplate(
        Conversation $conversation,
        ChannelTemplate $template,
        ?int $sentByUserId = null,
        array $parameters = [],
        ?int $inboxMessageId = null,
    ): ConversationMessage {
        if (! $conversation->channelEnum()->supportsTemplates()) {
            throw new RuntimeException($conversation->channelLabel().' does not support template messages.');
        }

        $format = $this->templateParameters->normalizeFormat(
            $template->parameter_format,
            (string) $template->body,
        );
        $renderedBody = $this->templateParameters->render(
            (string) $template->body,
            $parameters,
            $format,
        );

        $message = ConversationMessage::create([
            'inbox_message_id' => $inboxMessageId,
            'conversation_id' => $conversation->id,
            'account_id' => $conversation->account_id,
            'channel' => $conversation->channel,
            'direction' => 'outbound',
            'type' => 'template',
            'template_name' => $template->name,
            'template_payload' => [
                'language' => $template->language,
                'parameter_format' => $format,
                'category' => $template->category,
                'parameters' => $parameters,
            ],
            'body' => $renderedBody,
            'status' => 'pending',
            'sent_by' => $sentByUserId,
        ]);

        $this->touchConversationOnOutbound($conversation, $renderedBody ?: $template->name, $sentByUserId !== null);
        $this->inbox->mirror($conversation->refresh(), $message->refresh());
        $this->crm->syncMessageActivity($conversation->contact, $message);

        $this->queueMessage($message);

        return $message;
    }

    /**
     * Hand a pending outbound message to the driver for its channel.
     */
    public function dispatch(ConversationMessage $message): void
    {
        $account = $message->account;

        if (! $account) {
            $this->failMessage($message, 'Channel account not found.');

            return;
        }

        $recipientId = $message->conversation?->contact?->external_id;

        if (! $recipientId) {
            $this->failMessage($message, 'Contact channel ID not found.');

            return;
        }

        $driver = $this->channels->forAccount($account);
        $conversation = $message->conversation;
        $contact = $conversation?->contact;
        $inbox = (array) data_get($this->moduleSettings(), 'inbox', []);

        // Another connected app may hold the thread; our reply would silently
        // fail until we claim it back.
        if ($conversation?->thread_owner_app_id && ($inbox['take_thread_control'] ?? false) && $contact) {
            if ($driver->takeThreadControl($account, $contact)) {
                $conversation->update(['thread_owner_app_id' => null]);
            }
        }

        if ($contact && ($inbox['send_typing_indicator'] ?? true) && $account->channelEnum()->supportsSenderActions()) {
            $driver->sendTypingIndicator($account, $contact);
        }

        $result = $driver->send($message, $account, $recipientId, $this->isOutsideWindow($message->conversation));

        if ($contact && ($inbox['send_typing_indicator'] ?? true)) {
            $driver->sendTypingIndicator($account, $contact, false);
        }

        if (! $result->success) {
            $this->failMessage($message, (string) $result->error, $result->raw);

            return;
        }

        $message->update([
            'status' => 'sent',
            'external_message_id' => $result->externalMessageId,
            'sent_at' => now(),
            'raw_payload' => $result->raw,
        ]);
        $this->inbox->syncDelivery($message->refresh());

        event(new ConversationUpdated($message->conversation->refresh(), 'message_status'));
    }

    public function retry(ConversationMessage $message): ConversationMessage
    {
        if (! $message->isOutbound() || $message->status !== 'failed') {
            throw new RuntimeException('Only failed outbound messages can be retried.');
        }
        $message->update(['status' => 'pending', 'error_message' => null, 'failed_at' => null]);
        $this->queueMessage($message);

        return $message->refresh();
    }

    private function queueMessage(ConversationMessage $message): void
    {
        QueueDispatchService::dispatch(
            feature: 'conversation_messages',
            job: new SendMessageJob($message->id),
            createdBy: $message->sent_by,
            afterResponse: true,
        );
    }

    private function failMessage(ConversationMessage $message, string $error, ?array $raw = null): void
    {
        $message->update([
            'status' => 'failed',
            'error_message' => $error,
            'failed_at' => now(),
            ...($raw === null ? [] : ['raw_payload' => $raw]),
        ]);

        $message = $message->refresh();
        $this->inbox->syncDelivery($message);
        $this->notifications->deliveryFailed($message);
    }

    /**
     * Whether an agent may still type a freeform reply right now — either
     * inside the standard window, or inside the channel's extended
     * human-agent allowance when that is enabled.
     */
    public function canReplyFreeform(Conversation $conversation): bool
    {
        return ! $this->isOutsideWindow($conversation) || $this->humanAgentReplyAllowed($conversation);
    }

    /**
     * Whether the standard freeform window has lapsed, so the driver knows it
     * has to fall back to whatever the channel allows past that point.
     */
    private function isOutsideWindow(?Conversation $conversation): bool
    {
        return $conversation !== null
            && $conversation->messages()->where('direction', 'inbound')->exists()
            && ! $conversation->canSendFreeform();
    }

    private function guardWindow(Conversation $conversation): void
    {
        // Messenger and Instagram let a human agent keep answering for seven
        // days past the window, so the send may still proceed there.
        if ($this->canReplyFreeform($conversation)) {
            return;
        }

        $channel = $conversation->channelEnum();

        throw new RuntimeException(sprintf(
            'The %d-hour customer service window is closed. %s',
            $channel->freeformWindowHours(),
            $channel->supportsTemplates()
                ? 'Send an approved template message to re-open the conversation.'
                : 'Wait for the customer to message again before replying.',
        ));
    }

    private function humanAgentReplyAllowed(Conversation $conversation): bool
    {
        $extendedHours = $conversation->channelEnum()->humanAgentWindowHours();

        if ($extendedHours === null || ! $this->humanAgentTagEnabled()) {
            return false;
        }

        $lastInboundAt = $conversation->messages()
            ->where('direction', 'inbound')
            ->max('created_at');

        return $lastInboundAt !== null
            && Carbon::parse($lastInboundAt)->addHours($extendedHours)->isFuture();
    }

    private function humanAgentTagEnabled(): bool
    {
        return (bool) data_get($this->moduleSettings(), 'inbox.use_human_agent_tag', true);
    }

    private function moduleSettings(): array
    {
        return InstalledPackage::query()->where('slug', 'conversations')->value('settings') ?? [];
    }

    private function touchConversationOnOutbound(Conversation $conversation, string $preview, bool $staffReply = false): void
    {
        $conversation->update([
            ...($staffReply ? ['status' => 'pending'] : []),
            'last_message_at' => now(),
            'last_message_preview' => mb_substr($preview, 0, 120),
        ]);
    }
}
