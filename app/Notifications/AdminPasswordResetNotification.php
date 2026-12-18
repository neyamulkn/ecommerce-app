<?php

namespace App\Notifications;

use App\Services\TransactionalMailRouter;
use App\Support\EmailBrand;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AdminPasswordResetNotification extends Notification
{
    public function __construct(private readonly string $token) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim((string) config('app.url'), '/')
            .'/admin/reset-password/'.rawurlencode($this->token)
            .'?email='.rawurlencode((string) $notifiable->email);

        $message = (new MailMessage)
            ->subject('Reset your administrator password')
            ->view('emails.customer-account-action', [
                ...EmailBrand::details(),
                'preheader' => 'Use this secure link to reset your administrator password.',
                'eyebrow' => 'Account security',
                'title' => 'Reset your administrator password',
                'customerName' => $notifiable->name ?: 'Administrator',
                'bodyMessage' => 'We received a request to reset the password for your administrator account.',
                'actionLabel' => 'Reset password',
                'actionUrl' => $url,
                'expiryMessage' => 'This secure reset link expires in '.config('auth.passwords.users.expire', 60).' minutes.',
                'ignoreMessage' => 'If you did not request this, you can safely ignore this email.',
            ]);

        return app(TransactionalMailRouter::class)->route($message);
    }
}
