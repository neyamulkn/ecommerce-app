<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class CrmSendFirstResponseAlertsCommand extends Command
{
    protected $signature = 'crm:send-first-response-alerts';

    protected $description = 'Alert staff about new CRM leads that have not been contacted in time.';

    public function handle(): int
    {
        $service = 'Modules\\CRM\\Services\\CrmFirstResponseAlertService';

        if (! class_exists($service)) {
            $this->warn('CRM module is not installed.');

            return self::SUCCESS;
        }

        $sent = app($service)->sendDueAlerts();

        $this->info("Sent {$sent} CRM first response alert(s).");

        return self::SUCCESS;
    }
}
