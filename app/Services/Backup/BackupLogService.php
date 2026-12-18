<?php

namespace App\Services\Backup;

use App\Models\Backup;
use App\Models\BackupLog;
use App\Models\User;
use Illuminate\Http\Request;

class BackupLogService
{
    public function record(
        ?Backup $backup,
        string $action,
        string $message,
        ?User $user = null,
        ?Request $request = null,
        array $meta = []
    ): BackupLog {
        return BackupLog::create([
            'backup_id' => $backup?->id,
            'action' => $action,
            'message' => $message,
            'user_id' => $user?->id,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
            'meta' => $meta === [] ? null : $meta,
        ]);
    }
}
