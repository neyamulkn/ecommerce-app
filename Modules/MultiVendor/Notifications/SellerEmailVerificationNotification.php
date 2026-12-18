<?php

namespace Modules\MultiVendor\Notifications;

use App\Services\TransactionalMailRouter;
use App\Support\EmailBrand;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

class SellerEmailVerificationNotification extends Notification
{
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = URL::temporarySignedRoute('multi-vendor.email.verify', now()->addMinutes(60), [
            'id' => $notifiable->getKey(),
            'hash' => sha1($notifiable->getEmailForVerification()),
        ]);

        $message = (new MailMessage)
            ->subject('Verify your seller email address')
            ->view('emails.customer-account-action', [
                ...EmailBrand::details(),
                'preheader' => 'Confirm your email address for your seller account.',
                'eyebrow' => 'Seller email verification',
                'title' => 'Verify your email address',
                'customerName' => $notifiable->name ?: 'Seller',
                'bodyMessage' => 'Confirm your email address to continue setting up your seller account.',
                'actionLabel' => 'Verify email address',
                'actionUrl' => $url,
                'expiryMessage' => 'This secure verification link expires in 60 minutes.',
                'ignoreMessage' => 'If you did not register as a seller, you can safely ignore this email.',
            ]);

        return app(TransactionalMailRouter::class)->route($message);
    }
}
