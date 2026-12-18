<?php

namespace Modules\CRM\Providers;

use App\Contracts\Integrations\LeadGateway;
use App\Events\ContactFormSubmitted;
use App\Events\InvoiceFirstPaymentReceived;
use App\Events\SalesDocumentStatusChanged;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Modules\CRM\Listeners\ConvertContactSubmissionToLead;
use Modules\CRM\Listeners\SyncLeadFromSalesActivity;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Services\CrmLeadGateway;

class CRMServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'crm');
        $this->app->singleton(LeadGateway::class, CrmLeadGateway::class);
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__.'/../Resources/views', 'crm');

        Event::listen(ContactFormSubmitted::class, ConvertContactSubmissionToLead::class);
        Event::listen([SalesDocumentStatusChanged::class, InvoiceFirstPaymentReceived::class], SyncLeadFromSalesActivity::class);

        Relation::morphMap([
            'crm_customer' => CrmCustomer::class,
            'crm_lead' => CrmLead::class,
        ]);
    }
}
