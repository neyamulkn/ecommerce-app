<?php

namespace Modules\Conversations\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;
use Modules\Conversations\Models\ConversationMessage;

class MessageReceived implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;
    use SerializesModels;

    public function __construct(public readonly ConversationMessage $message)
    {
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("conversations.conversation.{$this->message->conversation_id}"),
            new PrivateChannel('conversations.inbox'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'conversations.message.received';
    }

    public function broadcastWith(): array
    {
        $conversation = $this->message->conversation;
        $contact = $conversation?->contact;

        return [
            'conversation_id' => $this->message->conversation_id,
            'message' => [
                'id' => $this->message->id,
                'direction' => $this->message->direction,
                'type' => $this->message->type,
                'body' => $this->message->body,
                'status' => $this->message->status,
                'created_at' => $this->message->created_at?->toIso8601String(),
            ],
            'contact' => $contact ? [
                'id' => $contact->id,
                'name' => $contact->resolved_name,
                'phone' => $contact->phone,
            ] : null,
            'unread_count' => $conversation?->unread_count,
            'last_message_preview' => $conversation?->last_message_preview,
        ];
    }
}
