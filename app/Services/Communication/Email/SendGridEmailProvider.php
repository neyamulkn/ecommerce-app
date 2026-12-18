<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Mime\Email;

class SendGridEmailProvider extends ApiEmailProvider
{
    public function key(): string
    {
        return 'sendgrid';
    }

    public function label(): string
    {
        return 'SendGrid';
    }

    public function description(): string
    {
        return 'Twilio SendGrid email API for transactional and marketing mail.';
    }

    public function docsUrl(): ?string
    {
        return 'https://app.sendgrid.com/settings/api_keys';
    }

    protected function credentialFields(): array
    {
        return [ProviderField::secret('api_key', 'API key', true, ['placeholder' => 'SG....'])];
    }

    public function send(Email $email, array $config): ?string
    {
        $this->requireConfig($config, ['api_key']);
        $personalization = array_filter([
            'to' => $this->contacts($email->getTo()),
            'cc' => $this->contacts($email->getCc()),
            'bcc' => $this->contacts($email->getBcc()),
        ]);
        // SendGrid requires the plain-text part to come before the HTML part.
        $content = array_values(array_filter([
            ($text = $this->text($email)) ? ['type' => 'text/plain', 'value' => $text] : null,
            ($html = $this->html($email)) ? ['type' => 'text/html', 'value' => $html] : null,
        ]));

        $payload = array_filter([
            'personalizations' => [$personalization],
            'from' => $this->contacts($email->getFrom())[0] ?? null,
            'reply_to' => $this->contacts($email->getReplyTo())[0] ?? null,
            'subject' => (string) $email->getSubject(),
            'content' => $content,
            'headers' => $this->customHeaders($email),
            'attachments' => array_map(fn (array $file): array => [
                'content' => $file['content'],
                'filename' => $file['name'],
                'type' => $file['type'],
                'disposition' => 'attachment',
            ], $this->attachments($email)),
        ]);

        $response = Http::withToken($config['api_key'])->post('https://api.sendgrid.com/v3/mail/send', $payload);

        return ProviderRequestException::check($response, $this->label())->header('X-Message-Id') ?: null;
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['api_key']);
        ProviderRequestException::check(Http::withToken($config['api_key'])->get('https://api.sendgrid.com/v3/scopes'), $this->label());
    }

    private function contacts(array $addresses): array
    {
        return array_map(fn (array $address): array => array_filter($address), $this->addresses($addresses));
    }
}
