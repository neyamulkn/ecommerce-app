<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;
use Symfony\Component\Mime\Email;

class PostmarkEmailProvider extends ApiEmailProvider
{
    public function key(): string
    {
        return 'postmark';
    }

    public function label(): string
    {
        return 'Postmark';
    }

    public function description(): string
    {
        return 'Fast transactional email with high inbox placement.';
    }

    public function docsUrl(): ?string
    {
        return 'https://account.postmarkapp.com/servers';
    }

    protected function credentialFields(): array
    {
        return [
            ProviderField::secret('server_token', 'Server API token'),
            ProviderField::text('message_stream', 'Message stream', false, [
                'default' => 'outbound',
                'help' => 'Use a broadcast stream for marketing email.',
                'advanced' => true,
            ]),
        ];
    }

    public function send(Email $email, array $config): ?string
    {
        $this->requireConfig($config, ['server_token']);
        $list = fn (array $addresses): ?string => $addresses === []
            ? null
            : implode(',', array_map(fn (array $address): string => $this->formatAddress($address), $this->addresses($addresses)));

        $payload = array_filter([
            'From' => $this->formatAddress($this->from($email)),
            'To' => $list($email->getTo()),
            'Cc' => $list($email->getCc()),
            'Bcc' => $list($email->getBcc()),
            'ReplyTo' => $list($email->getReplyTo()),
            'Subject' => (string) $email->getSubject(),
            'HtmlBody' => $this->html($email),
            'TextBody' => $this->text($email),
            'MessageStream' => $config['message_stream'] ?? 'outbound',
            'Headers' => collect($this->customHeaders($email))->map(fn (string $value, string $name): array => ['Name' => $name, 'Value' => $value])->values()->all(),
            'Attachments' => array_map(fn (array $file): array => [
                'Name' => $file['name'],
                'Content' => $file['content'],
                'ContentType' => $file['type'],
            ], $this->attachments($email)),
        ]);

        $response = $this->client($config)->post('https://api.postmarkapp.com/email', $payload);

        return ProviderRequestException::check($response, $this->label())->json('MessageID');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['server_token']);
        ProviderRequestException::check($this->client($config)->get('https://api.postmarkapp.com/server'), $this->label());
    }

    private function client(array $config)
    {
        return Http::acceptJson()->withHeaders(['X-Postmark-Server-Token' => $config['server_token']]);
    }
}
