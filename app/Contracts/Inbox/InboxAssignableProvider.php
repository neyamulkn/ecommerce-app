<?php

namespace App\Contracts\Inbox;

use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\User;

interface InboxAssignableProvider
{
    public function canAssign(InboxItem $item, InboxItemSource $source, User $actor): bool;

    /** @param array<int, int> $userIds */
    public function assign(InboxItem $item, InboxItemSource $source, array $userIds, User $actor): void;
}
