<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\WorkspaceContext;
use App\Events\InboxMessageReceived;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use Illuminate\Support\Facades\DB;

class InboxThreadService
{
    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly InboxContactService $contacts,
    ) {}

    public function create(
        array $itemData,
        array $sourceData,
        array $messageData,
        array $contactData = [],
    ): InboxItem {
        $message = null;

        $item = DB::transaction(function () use ($itemData, $sourceData, $messageData, $contactData, &$message): InboxItem {
            $workspaceKey = $this->workspace->key();
            $contact = $this->contacts->resolve($contactData, $sourceData);

            $now = now();
            $item = InboxItem::query()->create([
                ...$itemData,
                'workspace_key' => $workspaceKey,
                'contact_id' => $contact?->id,
                'opened_at' => $itemData['opened_at'] ?? $now,
                'last_activity_at' => $itemData['last_activity_at'] ?? $now,
            ]);

            $source = InboxItemSource::query()->create([
                ...$sourceData,
                'workspace_key' => $workspaceKey,
                'inbox_item_id' => $item->id,
                'is_primary' => $sourceData['is_primary'] ?? true,
            ]);

            $message = InboxMessage::query()->create([
                ...$messageData,
                'workspace_key' => $workspaceKey,
                'inbox_item_id' => $item->id,
                'inbox_item_source_id' => $source->id,
                'direction' => $messageData['direction'] ?? 'inbound',
                'visibility' => $messageData['visibility'] ?? 'public',
                'sender_type' => $messageData['sender_type'] ?? 'customer',
                'status' => $messageData['status'] ?? 'received',
            ]);

            $item->update([
                'last_message_id' => $message->id,
                'last_message_preview' => mb_substr((string) $message->body, 0, 240),
                'unread_count' => $message->direction === 'inbound' ? 1 : 0,
            ]);

            return $item->fresh(['contact', 'sources']);
        });

        if ($message) {
            InboxMessageReceived::dispatch($message);
        }

        return $item;
    }

    public function source(string $providerKey, string $sourceType, string|int $sourceId): ?InboxItemSource
    {
        return InboxItemSource::query()
            ->where('workspace_key', $this->workspace->key())
            ->where('provider_key', $providerKey)
            ->where('source_type', $sourceType)
            ->where('source_id', (string) $sourceId)
            ->first();
    }
}
