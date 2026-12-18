<?php

namespace App\Contracts\Inbox;

use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\InboxMessageDelivery;
use App\Models\User;

interface InboxProvider
{
    public const TAG = 'inbox.providers';

    public function key(): string;

    public function label(): string;

    public function permission(): string;

    public function canViewAll(User $user): bool;

    public function available(): bool;

    public function canReply(InboxItem $item, InboxItemSource $source, User $actor): bool;

    public function supportsVisibility(string $visibility): bool;

    public function supportsAttachments(): bool;

    /** @return array{max_files: int, max_file_mb: int, allowed_extensions: array<int, string>} */
    public function attachmentRules(): array;

    public function send(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        InboxMessageDelivery $delivery,
        User $actor,
        array $files = [],
    ): void;
}
