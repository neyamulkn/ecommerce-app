<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\WorkspaceContext;
use App\Events\InboxMessageReceived;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use Illuminate\Support\Facades\DB;

class InboxBridgeService
{
    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly InboxThreadService $threads,
        private readonly InboxContactService $contacts,
    ) {}

    public function ensure(
        string $providerKey,
        string $sourceType,
        string|int $sourceId,
        array $itemData,
        array $sourceData,
        array $contactData,
        array $initialMessage,
    ): InboxItem {
        $source = $this->threads->source($providerKey, $sourceType, $sourceId);

        if ($source) {
            $contact = $this->contacts->resolve($contactData, [
                ...$sourceData,
                'provider_key' => $providerKey,
            ]);
            $source->item->update(array_filter([
                ...$itemData,
                'contact_id' => $contact?->id,
            ], fn (mixed $value): bool => $value !== null));

            return $source->item->fresh(['contact', 'sources']);
        }

        return $this->threads->create(
            itemData: $itemData,
            sourceData: [
                ...$sourceData,
                'provider_key' => $providerKey,
                'source_type' => $sourceType,
                'source_id' => (string) $sourceId,
            ],
            messageData: $initialMessage,
            contactData: $contactData,
        );
    }

    public function mirrorMessage(InboxItemSource $source, string $externalMessageId, array $data): InboxMessage
    {
        $created = false;
        $direction = $data['direction'] ?? 'inbound';
        $message = DB::transaction(function () use ($source, $externalMessageId, $data, $direction, &$created): InboxMessage {
            $message = InboxMessage::query()->firstOrCreate(
                [
                    'inbox_item_source_id' => $source->id,
                    'external_message_id' => $externalMessageId,
                ],
                [
                    ...$data,
                    'workspace_key' => $this->workspace->key(),
                    'inbox_item_id' => $source->inbox_item_id,
                    'direction' => $direction,
                    'visibility' => $data['visibility'] ?? 'public',
                    'sender_type' => $data['sender_type'] ?? 'customer',
                    'status' => $data['status'] ?? 'received',
                ],
            );
            $created = $message->wasRecentlyCreated;

            if ($created) {
                $source->item()->update([
                    'last_message_id' => $message->id,
                    'last_message_preview' => mb_substr((string) $message->body, 0, 240),
                    'last_activity_at' => $message->created_at ?? now(),
                    'unread_count' => $direction === 'inbound'
                        ? DB::raw('unread_count + 1')
                        : $source->item->unread_count,
                ]);
            }

            return $message;
        });

        if ($created && $message->direction === 'inbound') {
            InboxMessageReceived::dispatch($message);
        }

        return $message;
    }
}
