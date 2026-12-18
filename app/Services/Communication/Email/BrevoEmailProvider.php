<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Mime\Email;

class BrevoEmailProvider extends ApiEmailProvider
{
    public function key(): string
    {
        return 'brevo';
    }

    public function label(): string
    {
        return 'Brevo (Sendinblue)';
    }

    public function description(): string
    {
        return 'Email API with a generous free tier, popular in Europe.';
    }

    public function docsUrl(): ?string
    {
        return 'https://app.brevo.com/settings/keys/api';
    }

    protected function credentialFields(): array
    {
        return [ProviderField::secret('api_key', 'API key', true, ['placeholder' => 'xkeysib-...'])];
    }

    public function send(Email $email, array $config): ?string
    {
        $this->requireConfig($config, ['api_key']);

        $payload = array_filter([
            'sender' => array_filter($this->from($email)),
            'to' => $this->contacts($email->getTo()),
            'cc' => $this->contacts($email->getCc()),
            'bcc' => $this->contacts($email->getBcc()),
            'replyTo' => $this->contacts($email->getReplyTo())[0] ?? null,
            'subject' => (string) $email->getSubject(),
            'htmlContent' => $this->html($email),
            'textContent' => $this->text($email),
            'headers' => $this->customHeaders($email),
            'attachment' => array_map(fn (array $file): array => [
                'name' => $file['name'],
                'content' => $file['content'],
            ], $this->attachments($email)),
        ]);

        $response = $this->client($config)->post('https://api.brevo.com/v3/smtp/email', $payload);

        return ProviderRequestException::check($response, $this->label())->json('messageId');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['api_key']);
        ProviderRequestException::check($this->client($config)->get('https://api.brevo.com/v3/account'), $this->label());
    }

    private function client(array $config)
    {
        return Http::acceptJson()->withHeaders(['api-key' => $config['api_key']]);
    }

    private function contacts(array $addresses): array
    {
        return array_map(fn (array $address): array => array_filter($address), $this->addresses($addresses));
    }
}
