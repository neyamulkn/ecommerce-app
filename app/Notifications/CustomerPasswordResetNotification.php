<?php

namespace App\Notifications;

use App\Services\TransactionalMailRouter;
use App\Support\EmailBrand;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class CustomerPasswordResetNotification extends Notification
{
    public function __construct(private readonly string $token) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = url('/reset-password/'.$this->token).'?email='.urlencode((string) $notifiable->email);

        $message = (new MailMessage)
            ->subject('Reset your customer account password')
            ->view('emails.customer-account-action', [
                ...EmailBrand::details(),
                'preheader' => 'Use this secure link to reset your customer account password.',
                'eyebrow' => 'Account security',
                'title' => 'Reset your password',
                'customerName' => $notifiable->name ?: 'Customer',
                'bodyMessage' => 'We received a request to reset your customer account password.',
                'actionLabel' => 'Reset password',
                'actionUrl' => $url,
                'expiryMessage' => 'This secure reset link expires in 60 minutes.',
                'ignoreMessage' => 'If you did not request a password reset, you can safely ignore this email.',
            ]);

        return app(TransactionalMailRouter::class)->route($message);
    }
}
