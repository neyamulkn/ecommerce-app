<?php

namespace App\Services\Communication\Email;

use App\Mail\Transport\ProviderApiTransport;
use App\Services\Communication\Contracts\EmailProvider;
use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;

/**
 * An email service reached over its HTTP API rather than SMTP. Sending goes through
 * ProviderApiTransport, so Laravel mailables and notifications work unchanged.
 */
abstract class ApiEmailProvider implements EmailProvider
{
    /** Sends the message and returns the provider's message id when it gives one. */
    abstract public function send(Email $email, array $config): ?string;

    /** @return array<int, array<string, mixed>> the provider's own credential fields */
    abstract protected function credentialFields(): array;

    public function fields(): array
    {
        return [...$this->credentialFields(), ...ProviderField::emailSender()];
    }

    public function mailerConfig(array $config): array
    {
        return ['transport' => ProviderApiTransport::NAME, 'provider' => $this->key(), 'config' => $config];
    }

    protected function requireConfig(array $config, array $keys): void
    {
        foreach ([...$keys, 'from_address'] as $key) {
            if (blank($config[$key] ?? null)) {
                throw new ProviderRequestException($this->label().' '.str($key)->headline()->lower().' is required.');
            }
        }
    }

    /** @return array<int, array{email: string, name: string}> */
    protected function addresses(array $addresses): array
    {
        return array_map(fn (Address $address): array => [
            'email' => $address->getAddress(),
            'name' => $address->getName(),
        ], $addresses);
    }

    protected function from(Email $email): array
    {
        return $this->addresses($email->getFrom())[0] ?? ['email' => '', 'name' => ''];
    }

    protected function html(Email $email): ?string
    {
        return $this->body($email->getHtmlBody());
    }

    protected function text(Email $email): ?string
    {
        return $this->body($email->getTextBody());
    }

    /** @return array<int, array{name: string, content: string, type: string}> base64 content */
    protected function attachments(Email $email): array
    {
        return array_map(fn ($part): array => [
            'name' => (string) ($part->getFilename() ?: 'attachment'),
            'content' => base64_encode($part->getBody()),
            'type' => $part->getMediaType().'/'.$part->getMediaSubtype(),
        ], $email->getAttachments());
    }

    /** Headers the message carries beyond the standard ones, such as List-Unsubscribe. */
    protected function customHeaders(Email $email): array
    {
        $standard = ['from', 'to', 'cc', 'bcc', 'reply-to', 'subject', 'date', 'message-id', 'mime-version', 'content-type', 'content-transfer-encoding', 'sender', 'return-path'];
        $headers = [];

        foreach ($email->getHeaders()->all() as $header) {
            if (! in_array(strtolower($header->getName()), $standard, true)) {
                $headers[$header->getName()] = $header->getBodyAsString();
            }
        }

        return $headers;
    }

    protected function formatAddress(array $address): string
    {
        return $address['name'] !== '' ? sprintf('"%s" <%s>', addcslashes($address['name'], '"\\'), $address['email']) : $address['email'];
    }

    private function body(mixed $body): ?string
    {
        if (is_resource($body)) {
            return stream_get_contents($body) ?: null;
        }

        return is_string($body) && $body !== '' ? $body : null;
    }
}
