<?php

namespace Modules\Ecommerce\Console;

use Illuminate\Console\Command;
use Modules\Ecommerce\Services\EcommerceCourierService;

class RefreshCourierParcels extends Command
{
    protected $signature = 'ecommerce:refresh-courier-parcels';

    protected $description = 'Ask the couriers for the latest status of parcels that are on their way';

    public function handle(EcommerceCourierService $couriers): int
    {
        $this->info("Checked {$couriers->refreshOpen()} parcels.");

        return self::SUCCESS;
    }
}
