<?php

namespace Modules\SupportTickets\Services;

use App\Models\InboxItem;
use App\Models\InboxMessage;
use App\Services\Inbox\InboxBridgeService;
use App\Services\Inbox\InboxThreadService;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketReply;

class SupportTicketInboxBridge
{
    public function __construct(
        private readonly InboxBridgeService $bridge,
        private readonly InboxThreadService $threads,
    ) {}

    public function ensure(SupportTicket $ticket): InboxItem
    {
        $item = $this->bridge->ensure(
            providerKey: 'support-tickets',
            sourceType: 'ticket',
            sourceId: $ticket->id,
            itemData: [
                'item_type' => 'ticket',
                'subject' => $ticket->subject,
                'status' => $this->status($ticket->status),
                'priority' => $ticket->priority,
                'assigned_to' => $ticket->assigned_to,
                'created_by' => $ticket->created_by,
                'last_activity_at' => $ticket->updated_at ?? now(),
                'resolved_at' => $ticket->resolved_at,
                'metadata' => ['ticket_number' => $ticket->ticket_number],
            ],
            sourceData: [
                'channel' => $ticket->source ?: 'portal',
                'can_reply' => true,
                'metadata' => ['ticket_number' => $ticket->ticket_number],
            ],
            contactData: [
                'name' => $ticket->customer_name,
                'email' => $ticket->customer_email,
                'phone' => $ticket->customer_phone,
            ],
            initialMessage: [
                'direction' => 'inbound',
                'visibility' => 'public',
                'sender_type' => 'customer',
                'sender_name' => $ticket->customer_name ?: 'Customer',
                'body' => $ticket->description,
                'external_message_id' => 'ticket-description:'.$ticket->id,
                'status' => 'received',
            ],
        );

        if ((int) $ticket->inbox_item_id !== (int) $item->id) {
            $ticket->forceFill(['inbox_item_id' => $item->id])->save();
        }
        $this->syncTicketAttachments($ticket, $item);

        return $item;
    }

    private function syncTicketAttachments(SupportTicket $ticket, InboxItem $item): void
    {
        $ticket->loadMissing('ticketAttachments');
        $message = $item->messages()
            ->where('external_message_id', 'ticket-description:'.$ticket->id)
            ->first();

        if (! $message) {
            return;
        }

        $externalIds = [];
        foreach ($ticket->ticketAttachments as $attachment) {
            $externalId = 'support-ticket-attachment:'.$attachment->id;
            $externalIds[] = $externalId;
            $downloadUrl = url("/api/v1/admin/support-tickets/{$ticket->id}/attachments/{$attachment->id}/download");
            $isImage = str_starts_with((string) $attachment->file_type, 'image/');
            $inboxAttachment = $message->attachments()->updateOrCreate(
                ['provider_key' => 'support-tickets', 'external_id' => $externalId],
                [
                    'kind' => $isImage ? 'image' : 'file',
                    'name' => $attachment->file_name,
                    'mime_type' => $attachment->file_type,
                    'size' => $attachment->file_size,
                    'url' => $downloadUrl,
                    'preview_url' => $isImage ? $downloadUrl : null,
                ],
            );
            if ((int) $attachment->inbox_attachment_id !== (int) $inboxAttachment->id) {
                $attachment->forceFill(['inbox_attachment_id' => $inboxAttachment->id])->save();
            }
        }

        $stale = $message->attachments()->where('provider_key', 'support-tickets');
        if ($externalIds !== []) {
            $stale->whereNotIn('external_id', $externalIds);
        }
        $stale->delete();
    }

    public function mirrorReply(SupportTicket $ticket, SupportTicketReply $reply): InboxMessage
    {
        $item = $this->ensure($ticket);
        $source = $this->threads->source('support-tickets', 'ticket', $ticket->id);

        if ($reply->inbox_message_id) {
            $message = InboxMessage::query()->findOrFail($reply->inbox_message_id);
            $message->update([
                'external_message_id' => 'support-ticket-reply:'.$reply->id,
                'status' => 'sent',
                'sent_at' => $reply->created_at ?? now(),
            ]);
            $this->syncAttachments($ticket, $reply, $message);

            return $message;
        }

        $message = $this->bridge->mirrorMessage($source, 'support-ticket-reply:'.$reply->id, [
            'direction' => $reply->author_type === 'customer' ? 'inbound' : 'outbound',
            'visibility' => $reply->is_internal ? 'internal' : 'public',
            'sender_type' => $reply->author_type,
            'sender_id' => $reply->author_id,
            'sender_name' => $reply->author_name,
            'message_type' => $reply->type === 'note' ? 'note' : 'text',
            'body' => $reply->message,
            'status' => $reply->author_type === 'customer' ? 'received' : 'sent',
            'sent_at' => $reply->author_type === 'customer' ? null : ($reply->created_at ?? now()),
        ]);
        $reply->forceFill(['inbox_message_id' => $message->id])->save();
        $this->syncAttachments($ticket, $reply, $message);

        return $message;
    }

    public function delete(SupportTicket $ticket): void
    {
        if ($ticket->inbox_item_id) {
            InboxItem::query()->whereKey($ticket->inbox_item_id)->delete();
        }
    }

    public function updateReply(SupportTicketReply $reply): void
    {
        if (! $reply->inbox_message_id) {
            return;
        }

        $message = InboxMessage::query()->find($reply->inbox_message_id);
        if (! $message) {
            return;
        }

        $message->update([
            'body' => $reply->message,
            'visibility' => $reply->is_internal ? 'internal' : 'public',
            'edited_at' => now(),
        ]);
        $this->syncAttachments($reply->ticket, $reply, $message);
    }

    public function deleteReply(SupportTicketReply $reply): void
    {
        if ($reply->inbox_message_id) {
            InboxMessage::query()->whereKey($reply->inbox_message_id)->delete();
        }
    }

    private function syncAttachments(SupportTicket $ticket, SupportTicketReply $reply, InboxMessage $message): void
    {
        $reply->loadMissing('attachments');
        $externalIds = [];

        foreach ($reply->attachments as $attachment) {
            $externalId = 'support-ticket-attachment:'.$attachment->id;
            $externalIds[] = $externalId;
            $downloadUrl = url("/api/v1/admin/support-tickets/{$ticket->id}/attachments/{$attachment->id}/download");
            $isImage = str_starts_with((string) $attachment->file_type, 'image/');
            $inboxAttachment = $message->attachments()->updateOrCreate(
                ['provider_key' => 'support-tickets', 'external_id' => $externalId],
                [
                    'kind' => $isImage ? 'image' : 'file',
                    'name' => $attachment->file_name,
                    'mime_type' => $attachment->file_type,
                    'size' => $attachment->file_size,
                    'url' => $downloadUrl,
                    'preview_url' => $isImage ? $downloadUrl : null,
                ],
            );
            if ((int) $attachment->inbox_attachment_id !== (int) $inboxAttachment->id) {
                $attachment->forceFill(['inbox_attachment_id' => $inboxAttachment->id])->save();
            }
        }

        $stale = $message->attachments()->where('provider_key', 'support-tickets');
        if ($externalIds !== []) {
            $stale->whereNotIn('external_id', $externalIds);
        }
        $stale->delete();
    }

    private function status(string $status): string
    {
        return match ($status) {
            'resolved', 'closed' => $status,
            'pending', 'awaiting_response' => 'pending',
            default => 'open',
        };
    }
}
