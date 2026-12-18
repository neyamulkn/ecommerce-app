<?php

namespace Modules\Conversations\Inbox;

use App\Contracts\Inbox\InboxAssignableProvider;
use App\Contracts\Inbox\InboxProvider;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\InboxMessageDelivery;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Services\ConversationService;
use Modules\Conversations\Services\MessageService;

class ConversationInboxProvider implements InboxAssignableProvider, InboxProvider
{
    public function __construct(
        private readonly ConversationService $conversations,
        private readonly MessageService $messages,
    ) {}

    public function key(): string
    {
        return 'conversations';
    }

    public function label(): string
    {
        return 'Conversations';
    }

    public function permission(): string
    {
        return 'conversations-inbox-list';
    }

    public function canViewAll(User $user): bool
    {
        return $user->isSuperAdmin() || $user->hasPermission('conversations-inbox-view-all');
    }

    public function available(): bool
    {
        return true;
    }

    public function canReply(InboxItem $item, InboxItemSource $source, User $actor): bool
    {
        $conversation = Conversation::query()->find($source->source_id);

        return (bool) $source->can_reply && $conversation !== null
            && ($actor->isSuperAdmin() || (
                $actor->hasPermission('conversations-inbox-reply')
                && $this->conversations->canAccess($conversation, $actor)
            ));
    }

    public function canAssign(InboxItem $item, InboxItemSource $source, User $actor): bool
    {
        return $actor->isSuperAdmin() || $actor->hasPermission('conversations-inbox-assign');
    }

    public function assign(InboxItem $item, InboxItemSource $source, array $userIds, User $actor): void
    {
        $conversation = Conversation::query()->findOrFail($source->source_id);
        $this->conversations->assign(
            $conversation,
            $userIds[0] ?? null,
            $conversation->assigned_team_id,
            $actor->id,
        );
    }

    public function supportsVisibility(string $visibility): bool
    {
        return $visibility === 'public';
    }

    public function supportsAttachments(): bool
    {
        return true;
    }

    public function attachmentRules(): array
    {
        return [
            'max_files' => 1,
            'max_file_mb' => (int) config('conversations.messages.max_upload_mb', 16),
            'allowed_extensions' => config('conversations.messages.allowed_extensions', []),
        ];
    }

    public function send(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        InboxMessageDelivery $delivery,
        User $actor,
        array $files = [],
    ): void {
        $conversation = Conversation::query()->findOrFail($source->source_id);
        /** @var UploadedFile|null $file */
        $file = $files[0] ?? null;
        $record = $file
            ? $this->messages->sendMedia(
                $conversation,
                $file,
                $this->messageType($file),
                $message->body,
                $actor->id,
                $message->id,
            )
            : $this->messages->sendText(
                $conversation,
                (string) $message->body,
                $actor->id,
                null,
                $message->id,
            );

        $delivery->update([
            'status' => 'queued',
            'external_id' => (string) $record->id,
            'attempts' => 1,
            'last_attempt_at' => now(),
        ]);
    }

    private function messageType(UploadedFile $file): string
    {
        $mimeType = (string) $file->getMimeType();

        return match (true) {
            str_starts_with($mimeType, 'image/') => 'image',
            str_starts_with($mimeType, 'audio/') => 'audio',
            str_starts_with($mimeType, 'video/') => 'video',
            default => 'document',
        };
    }
}
