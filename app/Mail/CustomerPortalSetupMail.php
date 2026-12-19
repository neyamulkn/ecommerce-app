<?php

namespace App\Mail;

use App\Models\Customer;
use App\Models\User;
use App\Services\Queue\QueueFallbackService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CustomerPortalSetupMail extends Mailable implements ShouldQueue
{
    use Queueable;
    use SerializesModels;

    public function __construct(public readonly User $portalUser, public readonly Customer $customer, public readonly string $setupUrl)
    {
        $this->onQueue(QueueFallbackService::QUEUE);
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Set up your customer account');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.customer-portal-setup');
    }
}
