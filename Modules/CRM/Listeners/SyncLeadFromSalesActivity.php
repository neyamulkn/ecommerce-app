<?php

namespace Modules\CRM\Listeners;

use App\Events\InvoiceFirstPaymentReceived;
use App\Events\SalesDocumentStatusChanged;
use Modules\CRM\Services\CrmSalesAutomationService;
use Throwable;

class SyncLeadFromSalesActivity
{
    public function __construct(private readonly CrmSalesAutomationService $automation) {}

    public function handle(SalesDocumentStatusChanged|InvoiceFirstPaymentReceived $event): void
    {
        // A CRM failure must never fail the sale or payment that triggered it.
        try {
            if ($event instanceof InvoiceFirstPaymentReceived) {
                $this->automation->handleInvoicePayment($event->invoiceId);

                return;
            }

            $this->automation->handleDocumentStatus($event->documentType, $event->documentId, $event->leadId, $event->status);
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
