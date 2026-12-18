<?php

namespace App\Inbox\Providers;

use App\Contracts\Inbox\InboxProvider;
use App\Jobs\SendInboxEnquiryReply;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\InboxMessageDelivery;
use App\Models\User;
use App\Services\Queue\QueueDispatchService;

class EnquiryInboxProvider implements InboxProvider
{
    public function key(): string
    {
        return 'enquiries';
    }

    public function label(): string
    {
        return 'Customer Enquiries';
    }

    public function permission(): string
    {
        return 'contacts';
    }

    public function canViewAll(User $user): bool
    {
        return $user->isSuperAdmin() || $user->hasPermission('contacts-view-all');
    }

    public function available(): bool
    {
        return true;
    }

    public function canReply(InboxItem $item, InboxItemSource $source, User $actor): bool
    {
        return $source->can_reply && filled($item->contact?->email)
            && ($actor->isSuperAdmin() || $actor->hasPermission($this->permission()));
    }

    public function supportsVisibility(string $visibility): bool
    {
        return in_array($visibility, ['public', 'internal'], true);
    }

    public function supportsAttachments(): bool
    {
        return false;
    }

    public function attachmentRules(): array
    {
        return config('inbox.attachments');
    }

    public function send(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        InboxMessageDelivery $delivery,
        User $actor,
        array $files = [],
    ): void {
        if ($message->visibility === 'internal') {
            $now = now();
            $message->update(['status' => 'sent', 'sent_at' => $now]);
            $delivery->update([
                'status' => 'sent',
                'attempts' => 1,
                'last_attempt_at' => $now,
                'sent_at' => $now,
            ]);

            return;
        }

        QueueDispatchService::dispatch(
            feature: 'inbox_delivery',
            job: new SendInboxEnquiryReply($delivery->id),
            createdBy: $actor->id,
        );
    }
}
