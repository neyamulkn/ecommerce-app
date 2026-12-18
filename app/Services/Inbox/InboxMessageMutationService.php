<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\InboxMutableMessageProvider;
use App\Contracts\Inbox\WorkspaceContext;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class InboxMessageMutationService
{
    /** @var array<int, array<string, true>> */
    private array $availableProvidersByActor = [];

    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly InboxProviderRegistry $providers,
    ) {}

    public function decorate(InboxItem $item, InboxMessage $message, User $actor): InboxMessage
    {
        $source = $message->source;
        $actions = [];

        if ($source && $this->actorCanAccessProvider($actor, $source->provider_key)) {
            $provider = $this->providers->get($source->provider_key);

            if ($provider instanceof InboxMutableMessageProvider) {
                if ($provider->canEditMessage($item, $source, $message, $actor)) {
                    $actions[] = 'edit';
                }
                if ($provider->canDeleteMessage($item, $source, $message, $actor)) {
                    $actions[] = 'delete';
                }
            }
        }

        $message->setAttribute('actions', $actions);
        $message->setAttribute('is_own', $message->sender_type === 'staff' && (int) $message->sender_id === (int) $actor->id);

        return $message;
    }

    public function update(
        InboxItem $item,
        InboxMessage $message,
        string $body,
        User $actor,
        array $files = [],
        array $removeAttachmentIds = [],
    ): InboxMessage {
        [$source, $provider] = $this->mutableProvider($item, $message, $actor);
        abort_unless($provider->canEditMessage($item, $source, $message, $actor), 403, 'You cannot edit this message.');

        $provider->updateExternalMessage($item, $source, $message, $body, $actor, $files, $removeAttachmentIds);

        DB::transaction(function () use ($item, $message, $body): void {
            $message->update(['body' => $body, 'edited_at' => now()]);

            if ((int) $item->last_message_id === (int) $message->id) {
                $item->update(['last_message_preview' => mb_substr($body, 0, 240)]);
            }
        });

        return $this->decorate($item, $message->fresh(['source', 'attachments', 'deliveries']), $actor);
    }

    public function delete(InboxItem $item, InboxMessage $message, User $actor): void
    {
        [$source, $provider] = $this->mutableProvider($item, $message, $actor);
        abort_unless($provider->canDeleteMessage($item, $source, $message, $actor), 403, 'You cannot delete this message.');

        $provider->deleteExternalMessage($item, $source, $message, $actor);

        DB::transaction(function () use ($item, $message): void {
            $wasLatest = (int) $item->last_message_id === (int) $message->id;
            $message->delete();

            if ($wasLatest) {
                $latest = $item->messages()->latest('id')->first();
                $item->update([
                    'last_message_id' => $latest?->id,
                    'last_message_preview' => $latest ? mb_substr((string) $latest->body, 0, 240) : null,
                    'last_activity_at' => $latest?->created_at ?? $item->created_at,
                ]);
            }
        });
    }

    private function actorCanAccessProvider(User $actor, string $providerKey): bool
    {
        $actorId = (int) $actor->id;
        $this->availableProvidersByActor[$actorId] ??= $this->providers
            ->availableFor($actor)
            ->keys()
            ->mapWithKeys(fn (string $key): array => [$key => true])
            ->all();

        return isset($this->availableProvidersByActor[$actorId][$providerKey]);
    }

    /** @return array{InboxItemSource, InboxMutableMessageProvider} */
    private function mutableProvider(InboxItem $item, InboxMessage $message, User $actor): array
    {
        abort_unless($message->inbox_item_id === $item->id && $message->workspace_key === $this->workspace->key(), 404);
        $source = $message->source;
        abort_unless($source && $source->inbox_item_id === $item->id, 404);
        abort_unless($this->actorCanAccessProvider($actor, $source->provider_key), 403);
        $provider = $this->providers->get($source->provider_key);
        abort_unless($provider instanceof InboxMutableMessageProvider, 422, 'This Inbox source does not support message changes.');

        return [$source, $provider];
    }
}
