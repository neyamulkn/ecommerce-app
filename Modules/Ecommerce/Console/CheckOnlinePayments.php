<?php

namespace Modules\Ecommerce\Console;

use Illuminate\Console\Command;
use Modules\Ecommerce\Services\EcommerceOnlineRefundService;
use Modules\Ecommerce\Services\EcommerceUnpaidOrderService;

class CheckOnlinePayments extends Command
{
    protected $signature = 'ecommerce:check-online-payments';

    protected $description = 'Find online payments without an answer, release orders that were never paid, and follow refunds';

    public function handle(EcommerceUnpaidOrderService $unpaid, EcommerceOnlineRefundService $refunds): int
    {
        $found = $unpaid->checkOpenPayments();
        $released = $unpaid->release();
        $this->info("Payments found: {$found}. Orders released: {$released}. Refunds checked: {$refunds->refreshOpen()}.");

        return self::SUCCESS;
    }
}
