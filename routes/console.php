<?php

use App\Models\QueueGlobalSetting;
use App\Services\ActivityTimelineService;
use App\Services\BlogService;
use App\Services\CurrencyRateApiService;
use App\Services\Queue\QueueFallbackService;
use App\Services\Queue\QueueSupervisorConfigService;
use App\Services\Queue\QueueWorkerService;
use App\Support\ModuleStatus;
use App\Support\Runtime\RuntimeHeartbeat;
use App\Support\ScheduledCommand;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Validation\ValidationException;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('runtime:heartbeat', function (): void {
    $result = app(RuntimeHeartbeat::class)->refreshIfDue();

    $this->info("Runtime heartbeat: {$result}");
})->purpose('Refresh the signed runtime authorization when it is due');

ScheduledCommand::register('runtime:heartbeat')->hourly()->withoutOverlapping();
ScheduledCommand::register('backup:auto-run')->everyMinute()->withoutOverlapping();
ScheduledCommand::register('queue:run-db-schedules')->everyMinute()->withoutOverlapping();
ScheduledCommand::register('crm:send-follow-up-reminders', module: 'CRM')->everyMinute()->withoutOverlapping()->onOneServer();
ScheduledCommand::register('crm:send-first-response-alerts', module: 'CRM')->everyFiveMinutes()->withoutOverlapping()->onOneServer();
ScheduledCommand::register('task-management:send-reminders', module: 'TaskManagement')->everyMinute()->withoutOverlapping();
ScheduledCommand::register('support-tickets:auto-close', module: 'SupportTickets')
    ->hourly()
    ->withoutOverlapping()
    ->onOneServer()
    ->when(fn (): bool => ModuleStatus::enabled('support-tickets'));
ScheduledCommand::register('support-tickets:process-sla', module: 'SupportTickets')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->onOneServer()
    ->when(fn (): bool => ModuleStatus::enabled('support-tickets'));
ScheduledCommand::register('conversations:process-automations', module: 'Conversations')->everyMinute()->withoutOverlapping()->onOneServer();
ScheduledCommand::register('quotations:expire')->dailyAt('00:10')->withoutOverlapping();
ScheduledCommand::register('proposals:expire')->dailyAt('00:15')->withoutOverlapping();
ScheduledCommand::register('hrm:mark-absentees', module: 'HRM')->dailyAt('00:20')->withoutOverlapping();
ScheduledCommand::register('hrm:auto-generate-payroll', module: 'HRM')->dailyAt('00:25')->withoutOverlapping();
ScheduledCommand::register('import-export:prune')->dailyAt('00:30')->withoutOverlapping();

Artisan::command('activity-logs:prune', function (ActivityTimelineService $activityTimelineService): void {
    $deleted = $activityTimelineService->pruneExpired();

    $this->info("Pruned {$deleted} activity log(s) older than ".ActivityTimelineService::RETENTION_DAYS.' days.');
})->purpose('Delete activity logs older than the retention period');

ScheduledCommand::register('activity-logs:prune')
    ->dailyAt('00:35')
    ->withoutOverlapping()
    ->onOneServer();

Artisan::command('blog:publish-scheduled', function (BlogService $blogs): void {
    $this->info($blogs->publishDue().' scheduled blog post(s) published.');
})->purpose('Publish blog posts whose scheduled time has arrived');

ScheduledCommand::register('blog:publish-scheduled')->everyMinute()->withoutOverlapping();

Artisan::command('currencies:sync-rates', function (CurrencyRateApiService $rates): int {
    try {
        $this->info($rates->sync()['message']);

        return 0;
    } catch (ValidationException $exception) {
        $this->error(collect($exception->errors())->flatten()->first());

        return 1;
    }
})->purpose('Update configured currency rates from the selected exchange rate provider');

ScheduledCommand::register('currencies:sync-rates')
    ->dailyAt('02:00')
    ->timezone('UTC')
    ->withoutOverlapping()
    ->when(fn (): bool => app(CurrencyRateApiService::class)->autoSyncEnabled());

// Registered last so it runs after every other task in the same minute. It works
// the queue for at most 40 seconds, so hosts without Supervisor still send mail
// and notifications. Runs in-process (no proc_open needed) and only while the
// worker method in Worker Setup is "Built-in".
Schedule::call(function (QueueSupervisorConfigService $workers): int {
    $global = QueueGlobalSetting::current();
    config(['queue.worker_name' => QueueWorkerService::schedulerWorkerName()]);

    return Artisan::call('queue:work', [
        '--queue' => implode(',', $workers->workloadQueues()),
        '--stop-when-empty' => true,
        '--max-time' => 40,
        '--tries' => $global->default_tries,
        '--timeout' => max(60, (int) $global->default_timeout),
    ]);
})
    ->name('queue:work (scheduler)')
    ->everyMinute()
    ->withoutOverlapping(10)
    ->when(fn (): bool => app(QueueSupervisorConfigService::class)->schedulerWorkerEnabled());

// Emails left waiting because no worker is online, or kept for a retry in Immediate mode.
Schedule::call(fn (QueueFallbackService $fallback): int => $fallback->work(40))
    ->name('queue:send-waiting-messages')
    ->everyMinute()
    ->withoutOverlapping(5);
