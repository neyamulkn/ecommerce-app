<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class InboxMessageService
{
    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly InboxProviderRegistry $providers,
    ) {}

    public function reply(InboxItem $item, InboxItemSource $source, array $data, User $actor, array $files = []): InboxMessage
    {
        abort_unless($source->inbox_item_id === $item->id && $source->workspace_key === $this->workspace->key(), 404);
        abort_unless($this->providers->availableFor($actor)->has($source->provider_key), 403);
        $provider = $this->providers->get($source->provider_key);
        abort_unless($provider->canReply($item, $source, $actor), 403, 'You cannot reply through this Inbox source.');
        abort_unless($provider->supportsVisibility($data['visibility'] ?? 'public'), 422, 'This Inbox source does not support that message visibility.');
        abort_if($files !== [] && ! $provider->supportsAttachments(), 422, 'This Inbox source does not support attachments.');
        if (! empty($data['reply_to_id'])) {
            abort_unless($item->messages()->whereKey($data['reply_to_id'])->exists(), 422, 'The replied message does not belong to this Inbox item.');
        }

        [$message, $delivery] = DB::transaction(function () use ($item, $source, $data, $actor, $files): array {
            $message = InboxMessage::query()->create([
                'workspace_key' => $this->workspace->key(),
                'inbox_item_id' => $item->id,
                'inbox_item_source_id' => $source->id,
                'reply_to_id' => $data['reply_to_id'] ?? null,
                'direction' => 'outbound',
                'visibility' => $data['visibility'] ?? 'public',
                'sender_type' => 'staff',
                'sender_id' => $actor->id,
                'sender_name' => $actor->name,
                'message_type' => $files !== [] && blank($data['body'] ?? null) ? 'attachment' : 'text',
                'body' => trim((string) ($data['body'] ?? '')),
                'status' => 'queued',
            ]);
            $delivery = $message->deliveries()->create([
                'workspace_key' => $this->workspace->key(),
                'inbox_item_source_id' => $source->id,
                'provider_key' => $source->provider_key,
                'channel' => $source->channel,
                'status' => 'queued',
            ]);
            $item->update([
                'last_message_id' => $message->id,
                'last_message_preview' => mb_substr((string) $message->body, 0, 240),
                'last_activity_at' => now(),
            ]);

            return [$message, $delivery];
        });

        try {
            $provider->send($item->loadMissing('contact'), $source, $message, $delivery, $actor, $files);
        } catch (Throwable $exception) {
            $delivery->update(['status' => 'failed', 'error_message' => mb_substr($exception->getMessage(), 0, 2000), 'last_attempt_at' => now()]);
            $message->update(['status' => 'failed', 'failed_at' => now()]);

            throw ValidationException::withMessages(['body' => [$exception->getMessage()]]);
        }

        return $message->fresh(['source', 'attachments', 'deliveries']);
    }
}
