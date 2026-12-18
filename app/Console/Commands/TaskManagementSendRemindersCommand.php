<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class TaskManagementSendRemindersCommand extends Command
{
    protected $signature = 'task-management:send-reminders';

    protected $description = 'Send due Task Management reminder notifications.';

    public function handle(): int
    {
        $service = 'Modules\\TaskManagement\\Services\\TaskManagementTaskReminderService';

        if (! class_exists($service)) {
            $this->warn('Task Management module is not installed.');

            return self::SUCCESS;
        }

        $reminders = app($service);
        $sent = $reminders->sendDueReminders();

        $this->info("Sent {$sent} task reminder notification(s).");

        return self::SUCCESS;
    }
}
