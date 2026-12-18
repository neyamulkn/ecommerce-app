<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class CrmSendFollowUpRemindersCommand extends Command
{
    protected $signature = 'crm:send-follow-up-reminders';

    protected $description = 'Send due CRM follow-up reminder notifications to assigned staff.';

    public function handle(): int
    {
        $service = 'Modules\\CRM\\Services\\CrmFollowUpReminderService';

        if (! class_exists($service)) {
            $this->warn('CRM module is not installed.');

            return self::SUCCESS;
        }

        $reminders = app($service);
        $sent = $reminders->sendDueReminders();

        $this->info("Sent {$sent} CRM follow-up reminder notification(s).");

        return self::SUCCESS;
    }
}
