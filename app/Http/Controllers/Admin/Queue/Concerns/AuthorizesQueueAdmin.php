<?php

namespace App\Http\Controllers\Admin\Queue\Concerns;

use Illuminate\Http\Request;

trait AuthorizesQueueAdmin
{
    protected function ensureQueueAdmin(Request $request): void
    {
        $user = $request->user();

        abort_unless($user && $user->isSuperAdmin(), 403, 'Only Super Admin can manage queue settings.');
    }
}
