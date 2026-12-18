<?php

namespace App\Contracts\Inbox;

use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\InboxMessage;
use App\Models\User;

/**
 * Optional provider contract for channels that support editing or deleting
 * already-sent messages. Providers that do not implement this contract remain
 * read/reply-only and Core never exposes unsupported actions to the UI.
 */
interface InboxMutableMessageProvider
{
    public function canEditMessage(InboxItem $item, InboxItemSource $source, InboxMessage $message, User $actor): bool;

    public function canDeleteMessage(InboxItem $item, InboxItemSource $source, InboxMessage $message, User $actor): bool;

    public function updateExternalMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        string $body,
        User $actor,
        array $files = [],
        array $removeAttachmentIds = [],
    ): void;

    public function deleteExternalMessage(
        InboxItem $item,
        InboxItemSource $source,
        InboxMessage $message,
        User $actor,
    ): void;
}
