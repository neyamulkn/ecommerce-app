<?php

namespace App\Console\Commands;

use App\Services\Quotation\QuotationManager;
use Illuminate\Console\Command;

class ExpireQuotationsCommand extends Command
{
    protected $signature = 'quotations:expire';

    protected $description = 'Mark sent quotations as expired after their validity date';

    public function handle(QuotationManager $manager): int
    {
        $count = $manager->expireDueQuotations();

        $this->info("Expired {$count} quotation(s).");

        return self::SUCCESS;
    }
}
