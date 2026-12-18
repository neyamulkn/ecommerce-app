<?php

namespace Modules\CRM\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Modules\CRM\Models\CrmCustomer;

class CrmCustomerPortalSetupMail extends Mailable
{
    use Queueable;
    use SerializesModels;

    public function __construct(
        public readonly User $portalUser,
        public readonly CrmCustomer $customer,
        public readonly string $setupUrl,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Set up your customer portal access'
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'crm::emails.customer-portal-setup',
            with: [
                'portalUser' => $this->portalUser,
                'customer' => $this->customer,
                'setupUrl' => $this->setupUrl,
                'appName' => config('app.name'),
            ],
        );
    }
}
