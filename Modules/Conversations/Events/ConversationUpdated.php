<?php

namespace Modules\Conversations\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;
use Modules\Conversations\Models\Conversation;

class ConversationUpdated implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;
    use SerializesModels;

    public function __construct(
        public readonly Conversation $conversation,
        public readonly string $reason,
    ) {
    }

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("conversations.conversation.{$this->conversation->id}"),
            new PrivateChannel('conversations.inbox'),
        ];
    }

    public function broadcastAs(): string
    {
        return 'conversations.conversation.updated';
    }

    public function broadcastWith(): array
    {
        return [
            'conversation_id' => $this->conversation->id,
            'status' => $this->conversation->status,
            'assigned_to' => $this->conversation->assigned_to,
            'assigned_team_id' => $this->conversation->assigned_team_id,
            'last_message_preview' => $this->conversation->last_message_preview,
            'unread_count' => $this->conversation->unread_count,
            'reason' => $this->reason,
        ];
    }
}
