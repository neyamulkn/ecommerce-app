<?php

namespace Modules\Ecommerce\Services;

use App\Models\Invoice;

class EcommerceInvoiceObserver
{
    public function __construct(private readonly EcommerceOrderBillingService $billing) {}

    public function saved(Invoice $invoice): void
    {
        $this->billing->syncOrderPaymentStatus($invoice);
    }
}
