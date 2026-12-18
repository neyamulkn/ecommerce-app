<?php

namespace App\Services\Communication\Contracts;

interface EmailProvider extends CommunicationProvider
{
    /** The Laravel mailer configuration (`mail.mailers.*`) for an account of this provider. */
    public function mailerConfig(array $config): array;
}
