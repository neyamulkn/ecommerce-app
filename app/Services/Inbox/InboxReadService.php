<?php

namespace App\Services\Inbox;

use App\Models\InboxItemRead;
use App\Models\InboxMessage;

class InboxReadService
{
    public function markRead(int $inboxItemId, int $userId): ?int
    {
        $latestMessageId = InboxMessage::query()
            ->where('inbox_item_id', $inboxItemId)
            ->max('id');

        if (! $latestMessageId) {
            return null;
        }

        InboxItemRead::query()->updateOrCreate(
            [
                'inbox_item_id' => $inboxItemId,
                'user_id' => $userId,
            ],
            [
                'last_read_message_id' => $latestMessageId,
                'read_at' => now(),
            ],
        );

        return (int) $latestMessageId;
    }
}
