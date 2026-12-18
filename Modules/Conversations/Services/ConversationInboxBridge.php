<?php

namespace Modules\Conversations\Services;

use App\Models\InboxItem;
use App\Models\InboxMessage;
use App\Services\Inbox\InboxBridgeService;
use App\Services\Inbox\InboxThreadService;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;

class ConversationInboxBridge
{
    public function __construct(
        private readonly InboxBridgeService $bridge,
        private readonly InboxThreadService $threads,
    ) {}

    public function mirror(Conversation $conversation, ConversationMessage $record): InboxMessage
    {
        $conversation->loadMissing('contact');
        $record->loadMissing(['media', 'sender', 'conversation.contact']);
        $contact = $conversation->contact;
        $item = $this->bridge->ensure(
            providerKey: 'conversations',
            sourceType: 'conversation',
            sourceId: $conversation->id,
            itemData: [
                'item_type' => 'conversation',
                'subject' => ($contact?->resolved_name ?: 'Customer').' - '.$conversation->channelLabel(),
                'status' => $conversation->status === 'closed' ? 'closed' : $conversation->status,
                'priority' => $conversation->priority ?: 'normal',
                'assigned_to' => $conversation->assigned_to,
                'last_activity_at' => $conversation->last_message_at ?? $record->created_at ?? now(),
            ],
            sourceData: [
                'channel' => $conversation->channel,
                'external_id' => (string) $contact?->external_id,
                'can_reply' => true,
                'metadata' => ['account_id' => $conversation->account_id],
            ],
            contactData: [
                'name' => $contact?->resolved_name,
                'email' => $contact?->email,
                'phone' => $contact?->phone,
                'avatar_url' => $contact?->avatar_url,
            ],
            initialMessage: $this->messageData($record),
        );

        if ((int) $conversation->inbox_item_id !== (int) $item->id) {
            $conversation->forceFill(['inbox_item_id' => $item->id])->save();
        }
        if ($contact && (int) $contact->inbox_contact_id !== (int) $item->contact_id) {
            $contact->forceFill(['inbox_contact_id' => $item->contact_id])->save();
        }

        if ($record->inbox_message_id) {
            $message = InboxMessage::query()->findOrFail($record->inbox_message_id);
            $this->syncDelivery($record, $message);
            $this->syncAttachments($record, $message);

            return $message;
        }

        $source = $this->threads->source('conversations', 'conversation', $conversation->id);
        $message = $this->bridge->mirrorMessage(
            $source,
            'conversation-message:'.$record->id,
            $this->messageData($record),
        );
        $record->forceFill(['inbox_message_id' => $message->id])->save();
        $this->syncDelivery($record, $message);
        $this->syncAttachments($record, $message);

        return $message;
    }

    public function syncConversation(Conversation $conversation): void
    {
        if (! $conversation->inbox_item_id) {
            return;
        }

        InboxItem::query()->whereKey($conversation->inbox_item_id)->update([
            'status' => $conversation->status === 'closed' ? 'closed' : $conversation->status,
            'priority' => $conversation->priority ?: 'normal',
            'assigned_to' => $conversation->assigned_to,
            'unread_count' => max(0, (int) $conversation->unread_count),
            'last_activity_at' => $conversation->last_message_at ?? $conversation->updated_at ?? now(),
        ]);
    }

    public function syncDelivery(ConversationMessage $record, ?InboxMessage $message = null): void
    {
        if (! $record->inbox_message_id && ! $message) {
            return;
        }

        $message ??= InboxMessage::query()->find($record->inbox_message_id);
        if (! $message) {
            return;
        }

        $status = match ($record->status) {
            'read' => 'seen',
            default => $record->status,
        };
        $message->update([
            'status' => $status,
            'sent_at' => $record->sent_at,
            'delivered_at' => $record->delivered_at,
            'seen_at' => $record->read_at,
            'failed_at' => $record->failed_at,
            'metadata' => ['conversation_message_id' => $record->id],
        ]);

        if ($record->direction === 'outbound') {
            $message->deliveries()->updateOrCreate(
                ['provider_key' => 'conversations'],
                [
                    'workspace_key' => $message->workspace_key,
                    'inbox_item_source_id' => $message->inbox_item_source_id,
                    'channel' => $record->channel,
                    'status' => $status,
                    'external_id' => $record->external_message_id,
                    'attempts' => 1,
                    'error_message' => $record->error_message,
                    'last_attempt_at' => $record->updated_at,
                    'sent_at' => $record->sent_at,
                    'delivered_at' => $record->delivered_at,
                    'seen_at' => $record->read_at,
                ],
            );
        }
    }

    private function syncAttachments(ConversationMessage $record, InboxMessage $message): void
    {
        $record->loadMissing('media');
        $externalIds = [];

        foreach ($record->media as $media) {
            $externalId = 'conversation-media:'.$media->id;
            $externalIds[] = $externalId;
            $isImage = str_starts_with((string) $media->mime_type, 'image/');
            $inboxAttachment = $message->attachments()->updateOrCreate(
                ['provider_key' => 'conversations', 'external_id' => $externalId],
                [
                    'kind' => $isImage ? 'image' : 'file',
                    'name' => $media->file_name ?: 'Attachment',
                    'mime_type' => $media->mime_type,
                    'size' => $media->size,
                    'url' => $media->url,
                    'preview_url' => $isImage ? $media->url : null,
                ],
            );
            if ((int) $media->inbox_attachment_id !== (int) $inboxAttachment->id) {
                $media->forceFill(['inbox_attachment_id' => $inboxAttachment->id])->save();
            }
        }

        $stale = $message->attachments()->where('provider_key', 'conversations');
        if ($externalIds !== []) {
            $stale->whereNotIn('external_id', $externalIds);
        }
        $stale->delete();
    }

    private function messageData(ConversationMessage $message): array
    {
        return [
            'direction' => $message->direction,
            'visibility' => 'public',
            'sender_type' => $message->direction === 'inbound' ? 'customer' : 'staff',
            'sender_id' => $message->sent_by,
            'sender_name' => $message->direction === 'inbound'
                ? ($message->conversation?->contact?->resolved_name ?: 'Customer')
                : ($message->sender?->name ?: 'Staff'),
            'message_type' => $message->type,
            'body' => $message->body,
            'external_message_id' => 'conversation-message:'.$message->id,
            'status' => $message->direction === 'inbound' ? 'received' : $message->status,
            'sent_at' => $message->sent_at,
            'delivered_at' => $message->delivered_at,
            'seen_at' => $message->read_at,
            'failed_at' => $message->failed_at,
            'metadata' => ['conversation_message_id' => $message->id],
        ];
    }
}
