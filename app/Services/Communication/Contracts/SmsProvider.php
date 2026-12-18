<?php

namespace App\Services\Communication\Contracts;

interface SmsProvider extends CommunicationProvider
{
    /**
     * Sends one text message and returns the provider's message id when it gives one.
     *
     * @param  string  $to  recipient in E.164 format, for example +14155550123
     */
    public function send(array $config, string $to, string $message): ?string;
}
