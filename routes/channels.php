<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('notifications.{userId}', function ($user, int $userId): bool {
    return (int) $user->id === $userId;
});

Broadcast::channel('conversations.conversation.{id}', function ($user, int $id): bool {
    return $user->hasPermission('conversations-inbox-list');
});

Broadcast::channel('conversations.inbox', function ($user): bool {
    return $user->hasPermission('conversations-inbox-list');
});
