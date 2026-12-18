<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\WorkspaceContext;

class DefaultWorkspaceContext implements WorkspaceContext
{
    public function key(): string
    {
        return (string) config('inbox.workspace_key', 'default');
    }
}
