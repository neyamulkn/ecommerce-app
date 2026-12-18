<?php

namespace Modules\MultiVendor\Notifications;

use App\Services\TransactionalMailRouter;
use App\Support\EmailBrand;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class SellerPasswordResetNotification extends Notification
{
    public function __construct(private readonly string $token) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = url('/seller/reset-password/'.$this->token).'?email='.urlencode((string) $notifiable->email);

        $message = (new MailMessage)
            ->subject('Reset your seller account password')
            ->view('emails.customer-account-action', [
                ...EmailBrand::details(),
                'preheader' => 'Use this secure link to reset your seller account password.',
                'eyebrow' => 'Seller account security',
                'title' => 'Reset your password',
                'customerName' => $notifiable->name ?: 'Seller',
                'bodyMessage' => 'We received a request to reset your seller account password.',
                'actionLabel' => 'Reset password',
                'actionUrl' => $url,
                'expiryMessage' => 'This secure reset link expires in 60 minutes.',
                'ignoreMessage' => 'If you did not request a password reset, you can safely ignore this email.',
            ]);

        return app(TransactionalMailRouter::class)->route($message);
    }
}
