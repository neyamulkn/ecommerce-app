<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Mime\Email;

class ResendEmailProvider extends ApiEmailProvider
{
    public function key(): string
    {
        return 'resend';
    }

    public function label(): string
    {
        return 'Resend';
    }

    public function description(): string
    {
        return 'Simple modern email API.';
    }

    public function docsUrl(): ?string
    {
        return 'https://resend.com/api-keys';
    }

    protected function credentialFields(): array
    {
        return [ProviderField::secret('api_key', 'API key', true, ['placeholder' => 're_...'])];
    }

    public function send(Email $email, array $config): ?string
    {
        $this->requireConfig($config, ['api_key']);
        $list = fn (array $addresses): array => array_map(fn (array $address): string => $this->formatAddress($address), $this->addresses($addresses));

        $payload = array_filter([
            'from' => $this->formatAddress($this->from($email)),
            'to' => $list($email->getTo()),
            'cc' => $list($email->getCc()),
            'bcc' => $list($email->getBcc()),
            'reply_to' => $list($email->getReplyTo()),
            'subject' => (string) $email->getSubject(),
            'html' => $this->html($email),
            'text' => $this->text($email),
            'headers' => $this->customHeaders($email),
            'attachments' => array_map(fn (array $file): array => [
                'filename' => $file['name'],
                'content' => $file['content'],
            ], $this->attachments($email)),
        ]);

        $response = Http::withToken($config['api_key'])->acceptJson()->post('https://api.resend.com/emails', $payload);

        return ProviderRequestException::check($response, $this->label())->json('id');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['api_key']);
        $response = Http::withToken($config['api_key'])->acceptJson()->get('https://api.resend.com/domains');

        // A send-only key cannot list domains but is still a valid key for sending.
        if ($response->status() === 401 && $response->json('name') === 'restricted_api_key') {
            return;
        }

        ProviderRequestException::check($response, $this->label());
    }
}
