<?php

namespace App\Mail\Transport;

use App\Services\Communication\Email\ApiEmailProvider;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\AbstractTransport;
use Symfony\Component\Mime\MessageConverter;

/** Sends Laravel mail through an email provider's HTTP API instead of SMTP. */
class ProviderApiTransport extends AbstractTransport
{
    public const NAME = 'communication_api';

    public function __construct(
        private readonly ApiEmailProvider $provider,
        private readonly array $config,
    ) {
        parent::__construct();
    }

    protected function doSend(SentMessage $message): void
    {
        $id = $this->provider->send(MessageConverter::toEmail($message->getOriginalMessage()), $this->config);

        if ($id) {
            $message->setMessageId($id);
        }
    }

    public function __toString(): string
    {
        return $this->provider->key().'+api';
    }
}
