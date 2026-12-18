<?php

namespace App\Console\Commands;

use App\Models\QueueGlobalSetting;
use App\Models\QueueScheduleSetting;
use App\Support\ScheduledCommand;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Throwable;

class QueueRunDbSchedulesCommand extends Command
{
    protected $signature = 'queue:run-db-schedules';

    protected $description = 'Run enabled queue-related schedule preferences stored in the database.';

    public function handle(): int
    {
        Cache::put('queue_manager.scheduler_heartbeat', now()->toISOString(), now()->addMinutes(5));
        // Checked here, in the scheduler's CLI PHP, which can differ from the web server's PHP.
        Cache::put('queue_manager.scheduler_mode', ScheduledCommand::canSpawnProcesses() ? 'process' : 'in_process', now()->addMinutes(5));

        QueueScheduleSetting::query()
            ->where('is_enabled', true)
            ->get()
            ->each(function (QueueScheduleSetting $setting): void {
                if (! $this->isDue($setting)) {
                    return;
                }

                try {
                    $parameters = $setting->parameters ?: [];

                    if ($setting->command_name === 'queue:prune-failed' && ! array_key_exists('--hours', $parameters)) {
                        $parameters['--hours'] = max(1, QueueGlobalSetting::current()->failed_job_retention_days) * 24;
                    }

                    Artisan::call($setting->command_name, $parameters);
                    $setting->update(['last_run_at' => now()]);
                    $this->line($setting->command_name.': '.trim(Artisan::output()));
                } catch (Throwable $exception) {
                    report($exception);
                    $this->error("{$setting->command_name}: {$exception->getMessage()}");
                }
            });

        return self::SUCCESS;
    }

    protected function isDue(QueueScheduleSetting $setting): bool
    {
        if (! $setting->last_run_at) {
            return true;
        }

        return match ($setting->frequency) {
            'hourly' => $setting->last_run_at->lt(now()->subHour()),
            'weekly' => $setting->last_run_at->lt(now()->subWeek()),
            'monthly' => $setting->last_run_at->lt(now()->subMonth()),
            default => $setting->last_run_at->lt(now()->subDay()),
        };
    }
}
