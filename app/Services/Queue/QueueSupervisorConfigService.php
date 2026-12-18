<?php

namespace App\Services\Queue;

use App\Models\InstalledPackage;
use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use App\Services\Packages\PackageStatusService;
use Cron\CronExpression;
use Illuminate\Console\Scheduling\CallbackEvent;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Horizon\Horizon;

class QueueSupervisorConfigService
{
    public const WORKLOAD_QUEUES = ['high', 'default', 'bulk', 'low'];

    public function commands(): array
    {
        $global = QueueGlobalSetting::current();
        $queues = implode(',', $this->workloadQueues());
        $timeout = (int) $global->default_timeout;
        $php = $this->shellArgument($this->phpCliBinary());
        $artisan = $this->shellArgument(base_path('artisan'));
        $interactivePrefix = PHP_OS_FAMILY === 'Windows' ? '& ' : '';
        $workerArguments = "queue:work --queue={$queues} --sleep=3 --tries={$global->default_tries} --timeout={$timeout}";
        $cronWorkerArguments = "{$workerArguments} --stop-when-empty --max-time=50";
        $cronLock = $this->shellArgument(storage_path('framework/queue-cron.lock'));
        $schedulerLock = $this->shellArgument(storage_path('framework/scheduler-cron.lock'));
        $schedulerCommand = "flock -n {$schedulerLock} {$php} {$artisan} schedule:run > /dev/null 2>&1";

        return [
            'current' => "{$interactivePrefix}{$php} {$artisan} {$cronWorkerArguments}",
            'restart' => "{$interactivePrefix}{$php} {$artisan} queue:restart",
            'scheduler_work' => "{$interactivePrefix}{$php} {$artisan} schedule:work",
            'supervisor_start' => implode(PHP_EOL, [
                'sudo supervisorctl reread',
                'sudo supervisorctl update',
                "sudo supervisorctl start 'gofly-worker:*'",
            ]),
            'cloudways' => "* * * * * flock -n {$cronLock} {$php} {$artisan} {$cronWorkerArguments} > /dev/null 2>&1",
            'cpanel' => "* * * * * flock -n {$cronLock} {$php} {$artisan} {$cronWorkerArguments} > /dev/null 2>&1",
            'scheduler' => "* * * * * {$schedulerCommand}",
            'scheduler_command' => $schedulerCommand,
        ];
    }

    public function environment(): array
    {
        return [
            'connection' => (string) config('queue.default', 'database'),
            'worker_required' => $this->workerRequired(),
            'worker_method' => QueueGlobalSetting::current()->worker_method,
            'scheduler_worker' => $this->schedulerWorkerEnabled(),
            'queues' => $this->workloadQueues(),
            'project_path' => base_path(),
            'artisan_path' => base_path('artisan'),
            'php_cli' => $this->phpCliBinary(),
            'os_family' => PHP_OS_FAMILY,
            'app_environment' => app()->environment(),
            'timezone' => business_timezone(),
            'scheduled_tasks' => count($this->scheduledEvents()),
            'scheduler_frequency' => 'Every minute',
        ];
    }

    public function scheduledTasks(int $page = 1, int $perPage = 10): array
    {
        $displayTimezone = business_timezone();

        $tasks = collect($this->scheduledEvents())
            ->map(function (Event $event) use ($displayTimezone): array {
                $command = $this->scheduledTaskCommand($event);
                $eventTimezone = $event->timezone ?: $displayTimezone;
                $nextRun = Carbon::instance(
                    (new CronExpression($event->expression))->getNextRunDate(now($eventTimezone))
                )->setTimezone($displayTimezone);

                return [
                    'name' => Str::of($command)->before(' ')->replace([':', '-', '_'], ' ')->title()->toString(),
                    'command' => $command,
                    'schedule' => $this->scheduleLabel($event->expression),
                    'expression' => $event->expression,
                    'next_run_at' => $nextRun->toIso8601String(),
                    'status' => $event->runsInEnvironment(app()->environment()) ? 'active' : 'inactive',
                ];
            })
            ->sortBy('next_run_at')
            ->values();
        $page = max(1, $page);
        $perPage = min(50, max(5, $perPage));
        $total = $tasks->count();

        return [
            'data' => $tasks->forPage($page, $perPage)->values()->all(),
            'meta' => [
                'current_page' => $page,
                'last_page' => max(1, (int) ceil($total / $perPage)),
                'per_page' => $perPage,
                'total' => $total,
            ],
        ];
    }

    public function supervisor(array $options = []): string
    {
        $global = QueueGlobalSetting::current();
        $queues = $options['queue_names'] ?? implode(',', $this->workloadQueues());
        $program = $options['program_name'] ?? 'gofly-worker';
        $php = $this->shellArgument($options['php_binary_path'] ?? $this->phpCliBinary());
        $artisan = $this->shellArgument($options['artisan_path'] ?? base_path('artisan'));
        $processes = max(1, min(8, (int) ($options['processes'] ?? 2)));
        $sleep = (int) ($options['sleep'] ?? 3);
        $tries = (int) ($options['tries'] ?? $global->default_tries);
        $timeout = (int) ($options['timeout'] ?? $global->default_timeout);
        $memory = (int) ($options['memory'] ?? 256);
        $user = $options['user'] ?? 'www-data';
        $stopwaitsecs = (int) ($options['stopwaitsecs'] ?? max(3600, $this->workerTimeout() + 60));
        $log = storage_path('logs/worker.log');

        return <<<CONF
[program:{$program}]
process_name=%(program_name)s_%(process_num)02d
command={$php} {$artisan} queue:work --queue={$queues} --sleep={$sleep} --tries={$tries} --timeout={$timeout} --memory={$memory}
autostart=true
autorestart=true
stopasgroup=true
killasgroup=true
user={$user}
numprocs={$processes}
redirect_stderr=true
stdout_logfile={$log}
stopwaitsecs={$stopwaitsecs}
CONF;
    }

    public function horizonSuggestion(): array
    {
        return [
            'installed' => class_exists(Horizon::class),
            'dashboard_url' => url('/horizon'),
            'config' => [
                'high' => ['queue' => ['high'], 'minProcesses' => 2, 'maxProcesses' => 8, 'balance' => 'auto'],
                'default' => ['queue' => ['default'], 'minProcesses' => 1, 'maxProcesses' => 4, 'balance' => 'auto'],
                'bulk' => ['queue' => ['bulk'], 'minProcesses' => 1, 'maxProcesses' => 4, 'balance' => 'auto'],
                'low' => ['queue' => ['low'], 'minProcesses' => 1, 'maxProcesses' => 2, 'balance' => 'simple'],
            ],
        ];
    }

    public function workerRequired(): bool
    {
        $global = QueueGlobalSetting::current();

        return ! $global->maintenance_mode
            && config('queue.default', 'database') !== 'sync'
            && $global->async_enabled;
    }

    /** True when schedule:run should work the queue itself (Worker Setup → Built-in). */
    public function schedulerWorkerEnabled(): bool
    {
        return $this->workerRequired()
            && QueueGlobalSetting::current()->worker_method === QueueGlobalSetting::WORKER_SCHEDULER;
    }

    public function workloadQueues(): array
    {
        $global = QueueGlobalSetting::current();
        $configured = collect($global->priority_order ?: self::WORKLOAD_QUEUES)
            ->map(fn (string $queue): string => $queue === 'marketing' ? 'bulk' : $queue);

        $featureQueues = QueueFeatureSetting::query()
            ->where('is_enabled', true)
            ->where('run_async', true)
            ->where(function ($query): void {
                $query->whereNull('module_slug')
                    ->orWhereIn(
                        'module_slug',
                        app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE)
                    );
            })
            ->pluck('queue_name')
            ->map(fn (string $queue): string => $queue === 'marketing' ? 'bulk' : $queue);

        return $configured
            ->concat(self::WORKLOAD_QUEUES)
            ->concat($featureQueues)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function scheduledEvents(): array
    {
        // Console routes register schedules; HTTP requests do not load them automatically.
        app(Kernel::class)->bootstrap();

        return app(Schedule::class)->events();
    }

    protected function workerTimeout(): int
    {
        $global = QueueGlobalSetting::current();
        $featureTimeout = QueueFeatureSetting::query()
            ->where('is_enabled', true)
            ->where('run_async', true)
            ->max('timeout');

        return max((int) $global->default_timeout, (int) $featureTimeout);
    }

    protected function phpCliBinary(): string
    {
        if (PHP_OS_FAMILY === 'Windows') {
            $candidates = array_unique([
                dirname(PHP_BINARY).DIRECTORY_SEPARATOR.'php.exe',
                PHP_BINDIR.DIRECTORY_SEPARATOR.'php.exe',
            ]);

            foreach ($candidates as $candidate) {
                if (is_file($candidate)) {
                    return $candidate;
                }
            }

            return 'php';
        }

        $candidate = PHP_BINDIR.DIRECTORY_SEPARATOR.'php';

        return is_executable($candidate) ? $candidate : 'php';
    }

    protected function scheduledTaskCommand(Event $event): string
    {
        if ($event instanceof CallbackEvent) {
            return $event->getSummaryForDisplay();
        }

        $command = Event::normalizeCommand($event->command ?? 'Scheduled task');

        return Str::of($command)->after('php artisan ')->trim()->toString();
    }

    protected function scheduleLabel(string $expression): string
    {
        [$minute, $hour, $day, $month, $weekday] = array_pad(preg_split('/\s+/', trim($expression)), 5, '*');
        $time = is_numeric($minute) && is_numeric($hour)
            ? Carbon::createFromTime((int) $hour, (int) $minute)->format('g:i A')
            : null;

        if ($expression === '* * * * *') {
            return 'Every minute';
        }

        if ($minute === '0' && $hour === '*' && $day === '*' && $month === '*' && $weekday === '*') {
            return 'Every hour';
        }

        if ($time && $day === '*' && $month === '*' && $weekday === '*') {
            return "Daily at {$time}";
        }

        if ($time && is_numeric($day) && $month === '*' && $weekday === '*') {
            return "Monthly on day {$day} at {$time}";
        }

        return "Cron: {$expression}";
    }

    protected function shellArgument(string $value): string
    {
        if (preg_match('/^[A-Za-z0-9_:\/\\.\-]+$/', $value) === 1) {
            return $value;
        }

        return escapeshellarg($value);
    }
}
