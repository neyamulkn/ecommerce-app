<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Mime\Email;

class MailgunEmailProvider extends ApiEmailProvider
{
    public function key(): string
    {
        return 'mailgun';
    }

    public function label(): string
    {
        return 'Mailgun';
    }

    public function description(): string
    {
        return 'Developer email API with detailed delivery logs.';
    }

    public function docsUrl(): ?string
    {
        return 'https://app.mailgun.com/settings/api_security';
    }

    protected function credentialFields(): array
    {
        return [
            ProviderField::text('domain', 'Sending domain', true, ['placeholder' => 'mg.example.com']),
            ProviderField::secret('api_key', 'API key'),
            ProviderField::select('region', 'Region', ['us' => 'US', 'eu' => 'EU'], 'us'),
        ];
    }

    public function send(Email $email, array $config): ?string
    {
        $this->requireConfig($config, ['domain', 'api_key']);
        $parts = [
            ['name' => 'from', 'contents' => $this->formatAddress($this->from($email))],
            ['name' => 'subject', 'contents' => (string) $email->getSubject()],
        ];

        foreach (['to' => $email->getTo(), 'cc' => $email->getCc(), 'bcc' => $email->getBcc()] as $name => $addresses) {
            foreach ($this->addresses($addresses) as $address) {
                $parts[] = ['name' => $name, 'contents' => $this->formatAddress($address)];
            }
        }

        foreach (array_filter(['html' => $this->html($email), 'text' => $this->text($email)]) as $name => $body) {
            $parts[] = ['name' => $name, 'contents' => $body];
        }

        if ($replyTo = $this->addresses($email->getReplyTo())[0] ?? null) {
            $parts[] = ['name' => 'h:Reply-To', 'contents' => $this->formatAddress($replyTo)];
        }

        foreach ($this->customHeaders($email) as $header => $value) {
            $parts[] = ['name' => "h:{$header}", 'contents' => $value];
        }

        foreach ($email->getAttachments() as $attachment) {
            $parts[] = ['name' => 'attachment', 'contents' => $attachment->getBody(), 'filename' => $attachment->getFilename() ?: 'attachment'];
        }

        $response = Http::withBasicAuth('api', $config['api_key'])
            ->asMultipart()
            ->post($this->baseUrl($config).'/v3/'.rawurlencode($config['domain']).'/messages', $parts);

        return ProviderRequestException::check($response, $this->label())->json('id');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['domain', 'api_key']);

        ProviderRequestException::check(
            Http::withBasicAuth('api', $config['api_key'])->get($this->baseUrl($config).'/v3/domains/'.rawurlencode($config['domain'])),
            $this->label(),
        );
    }

    private function baseUrl(array $config): string
    {
        return ($config['region'] ?? 'us') === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net';
    }
}
