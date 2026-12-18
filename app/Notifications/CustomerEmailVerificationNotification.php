<?php

namespace App\Notifications;

use App\Services\TransactionalMailRouter;
use App\Support\EmailBrand;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

class CustomerEmailVerificationNotification extends Notification
{
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = URL::temporarySignedRoute(
            'customer.verification.verify',
            now()->addMinutes(60),
            [
                'id' => $notifiable->getKey(),
                'hash' => sha1($notifiable->getEmailForVerification()),
            ],
        );

        $message = (new MailMessage)
            ->subject('Verify your email address')
            ->view('emails.customer-account-action', [
                ...EmailBrand::details(),
                'preheader' => 'Confirm your email address to secure your customer account.',
                'eyebrow' => 'Email verification',
                'title' => 'Verify your email address',
                'customerName' => $notifiable->name ?: 'Customer',
                'bodyMessage' => 'Confirm this email address to finish securing your customer account.',
                'actionLabel' => 'Verify email address',
                'actionUrl' => $url,
                'expiryMessage' => 'This secure verification link expires in 60 minutes.',
                'ignoreMessage' => 'If you did not create this account, you can safely ignore this email.',
            ]);

        return app(TransactionalMailRouter::class)->route($message);
    }
}
