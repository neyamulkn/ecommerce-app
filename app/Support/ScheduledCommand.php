<?php

namespace App\Support;

use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Artisan;

/**
 * Schedules an Artisan command so it runs on any host.
 *
 * Schedule::command() starts every run as a child process through proc_open,
 * which shared hosts (Hostinger, cPanel) often disable, so every run fails.
 * Without proc_open the command runs inside the schedule:run process instead.
 * A run is skipped quietly when its module folder or the command is missing,
 * so one schedule works on installs that ship fewer modules.
 */
class ScheduledCommand
{
    public static function register(string $command, array $parameters = [], ?string $module = null): Event
    {
        $schedule = app(Schedule::class);

        $event = static::canSpawnProcesses()
            ? $schedule->command($command, $parameters)
            : $schedule->call(fn (): int => Artisan::call($command, $parameters))->name($command);

        return $event->when(fn (): bool => static::available($command, $module));
    }

    public static function canSpawnProcesses(): bool
    {
        // Functions listed in disable_functions do not exist on PHP 8+.
        return function_exists('proc_open');
    }

    protected static function available(string $command, ?string $module): bool
    {
        if ($module !== null && ! is_dir(base_path("Modules/{$module}"))) {
            return false;
        }

        return array_key_exists($command, Artisan::all());
    }
}
