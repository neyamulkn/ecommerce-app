<?php

namespace App\Services;

use Illuminate\Notifications\Messages\MailMessage;

class TransactionalMailRouter
{
    public function __construct(
        private readonly CommunicationAccountService $accounts,
    ) {}

    public function route(MailMessage $message): MailMessage
    {
        $account = $this->accounts->resolve('email', 'transactional');

        if (! $account) {
            return $message;
        }

        $mailer = $this->accounts->configureEmailMailer($account);
        $settings = $account->settings ?? [];

        // API providers reject a From address that is not verified for the account.
        if (filled($settings['from_address'] ?? null)) {
            $message->from($settings['from_address'], ($settings['from_name'] ?? null) ?: config('app.name'));
        }

        if (filled($settings['reply_to'] ?? null)) {
            $message->replyTo($settings['reply_to']);
        }

        return $message->mailer($mailer);
    }
}
