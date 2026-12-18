<?php

namespace Modules\SupportTickets\Inbox;

use App\Contracts\Inbox\InboxAssignableProvider;
use App\Contracts\Inbox\InboxMutableMessageProvider;
use App\Contracts\Inbox\InboxProvider;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\InboxMessageDelivery;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Models\SupportTicketReply;
use Modules\SupportTickets\Services\SupportTicketService;

class SupportTicketInboxProvider implements InboxAssignableProvider, InboxMutableMessageProvider, InboxProvider
{
    /** @var array<int, SupportTicket|null> */
    private array $ticketsBySource = [];

    public function __construct(private readonly SupportTicketService $tickets) {}

    public function key(): string
    {
        return 'support-tickets';
    }

    public function label(): string
    {
        return 'Support Tickets';
    }

    public function permission(): string
    {
        return 'support-tickets-list';
    }

    public function canViewAll(User $user): bool
    {
        return $user->isSuperAdmin() || $user->hasPermission('support-tickets-manage');
    }

    public function available(): bool
    {
        return true;
    }

    public function canReply(InboxItem $item, InboxItemSource $source, User $actor): bool
    {
        $ticket = SupportTicket::query()->find($source->source_id);

        return (bool) $source->can_reply && ($ticket?->canReply($actor) ?? false);
    }

    public function canAssign(InboxItem $item, InboxItemSource $source, User $actor): bool
    {
        return $actor->isSuperAdmin() || $actor->hasPermission('support-tickets-assign');
    }

    public function assign(InboxItem $item, InboxItemSource $source, array $userIds, User $actor): void
    {
        $ticket = SupportTicket::query()->findOrFail($source->source_id);
        $this->tickets->assign($ticket, $userIds, $actor);
    }

    public function canEditMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        User $actor,
    ): bool {
        return $this->canManageMessage($item, $source, $message, $actor, 'updateReply');
    }

    public function canDeleteMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        User $actor,
    ): bool {
        return $this->canManageMessage($item, $source, $message, $actor, 'deleteReply');
    }

    public function updateExternalMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        string $body,
        User $actor,
        array $files = [],
        array $removeAttachmentIds = [],
    ): void {
        $ticket = $this->ticketForSource($source);
        abort_unless($ticket, 404);

        $reply = $this->replyForMessage($ticket, $message);
        $this->tickets->updateReply(
            $ticket,
            $reply,
            ['message' => $body, 'is_internal' => $reply->is_internal],
            $actor,
            $files,
            $this->supportAttachmentIds($message, $removeAttachmentIds),
        );
    }

    public function deleteExternalMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        User $actor,
    ): void {
        $ticket = $this->ticketForSource($source);
        abort_unless($ticket, 404);

        $this->tickets->deleteReply(
            $ticket,
            $this->replyForMessage($ticket, $message),
            $actor,
            syncInbox: false,
        );
    }

    public function supportsVisibility(string $visibility): bool
    {
        return in_array($visibility, ['public', 'internal'], true);
    }

    public function supportsAttachments(): bool
    {
        return true;
    }

    public function attachmentRules(): array
    {
        return $this->tickets->formOptions()['reply_attachment_limits'];
    }

    public function send(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        InboxMessageDelivery $delivery,
        User $actor,
        array $files = [],
    ): void {
        $ticket = SupportTicket::query()->findOrFail($source->source_id);
        $reply = $this->tickets->addReply($ticket, [
            'message' => $message->body,
            'is_internal' => $message->visibility === 'internal',
            'type' => $message->visibility === 'internal' ? 'note' : 'reply',
            '_inbox_message_id' => $message->id,
        ], $actor, $files);

        $now = now();
        $message->update([
            'external_message_id' => 'support-ticket-reply:'.$reply->id,
            'status' => 'sent',
            'sent_at' => $now,
        ]);
        $delivery->update([
            'status' => 'sent',
            'external_id' => (string) $reply->id,
            'attempts' => 1,
            'last_attempt_at' => $now,
            'sent_at' => $now,
        ]);
    }

    private function canManageMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        User $actor,
        string $ability,
    ): bool {
        if (
            (int) $source->inbox_item_id !== (int) $item->id
            || $source->provider_key !== $this->key()
            || $source->source_type !== 'ticket'
            || (int) $message->inbox_item_id !== (int) $item->id
            || (int) $message->inbox_item_source_id !== (int) $source->id
            || $message->direction !== 'outbound'
            || $message->sender_type !== 'staff'
            || ! $message->sender_id
            || ! str_starts_with((string) $message->external_message_id, 'support-ticket-reply:')
        ) {
            return false;
        }

        $ticket = $this->ticketForSource($source);
        if (! $ticket) {
            return false;
        }

        $reply = new SupportTicketReply([
            'ticket_id' => $ticket->id,
            'author_id' => $message->sender_id,
            'author_type' => $message->sender_type,
        ]);

        return Gate::forUser($actor)->allows($ability, [$ticket, $reply]);
    }

    private function ticketForSource(InboxItemSource $source): ?SupportTicket
    {
        $ticketId = (int) $source->source_id;
        if ($ticketId < 1) {
            return null;
        }

        if (! array_key_exists($ticketId, $this->ticketsBySource)) {
            $this->ticketsBySource[$ticketId] = SupportTicket::query()->find($ticketId);
        }

        return $this->ticketsBySource[$ticketId];
    }

    private function supportAttachmentIds(InboxMessage $message, array $attachmentIds): array
    {
        $ids = collect($attachmentIds)
            ->map(fn ($id): int => (int) $id)
            ->filter()
            ->unique()
            ->values();

        if ($ids->isEmpty()) {
            return [];
        }

        $attachments = $message->attachments()
            ->whereKey($ids)
            ->where('provider_key', $this->key())
            ->get(['id']);

        abort_unless($attachments->count() === $ids->count(), 422, 'One or more attachments do not belong to this message.');

        $supportAttachmentIds = SupportTicketAttachment::query()
            ->whereIn('inbox_attachment_id', $attachments->pluck('id'))
            ->pluck('id');
        abort_unless($supportAttachmentIds->count() === $ids->count(), 422, 'The attachment source is invalid.');

        return $supportAttachmentIds->map(fn ($id): int => (int) $id)->all();
    }

    private function replyForMessage(SupportTicket $ticket, InboxMessage $message): SupportTicketReply
    {
        return SupportTicketReply::query()
            ->where('ticket_id', $ticket->id)
            ->where('inbox_message_id', $message->id)
            ->firstOrFail();
    }
}
