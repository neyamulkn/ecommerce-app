<?php

namespace App\Services\Queue;

use App\Models\QueueServerActionLog;
use App\Models\QueueWorkerHeartbeat;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use RuntimeException;

class QueueServerControlService
{
    public function enabled(): bool
    {
        return (bool) env('QUEUE_ADMIN_SERVER_CONTROL', false);
    }

    public function run(string $action, User $user, ?Request $request = null): QueueServerActionLog
    {
        if (! $this->enabled()) {
            throw new RuntimeException('Advanced server control is disabled.');
        }

        if (! $user->isSuperAdmin()) {
            throw new RuntimeException('Only Super Admin can run queue server actions.');
        }

        $commands = [
            'restart_workers' => ['artisan' => 'queue:restart', 'label' => 'php artisan queue:restart'],
            'clear_queue_cache' => ['artisan' => 'cache:forget', 'parameters' => ['key' => QueueSettingsCacheService::CACHE_KEY], 'label' => 'clear queue settings cache'],
            'check_worker_status' => ['artisan' => null, 'label' => 'check stored queue worker heartbeats'],
        ];

        if (! isset($commands[$action])) {
            throw new RuntimeException('This server action is not whitelisted.');
        }

        $log = QueueServerActionLog::create([
            'user_id' => $user->id,
            'action' => $action,
            'status' => 'running',
            'command' => $commands[$action]['label'],
            'ip_address' => $request?->ip(),
        ]);

        try {
            if ($action === 'clear_queue_cache') {
                app(QueueSettingsCacheService::class)->clear();
                $output = 'Queue settings cache cleared.';
            } elseif ($action === 'check_worker_status') {
                $online = QueueWorkerHeartbeat::query()->where('status', 'online')->where('last_seen_at', '>=', now()->subMinutes(5))->count();
                $output = "Online workers: {$online}";
            } else {
                Artisan::call($commands[$action]['artisan'], $commands[$action]['parameters'] ?? []);
                $output = Artisan::output();
            }

            $log->update(['status' => 'success', 'output' => $output]);
        } catch (\Throwable $exception) {
            $log->update(['status' => 'failed', 'output' => $exception->getMessage()]);
        }

        return $log->refresh();
    }
}
