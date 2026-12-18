<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class AfricasTalkingSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'africastalking';
    }

    public function label(): string
    {
        return 'Africa’s Talking';
    }

    public function description(): string
    {
        return 'SMS across Kenya, Nigeria, Uganda, Tanzania and more of Africa.';
    }

    public function docsUrl(): ?string
    {
        return 'https://account.africastalking.com/apps';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('username', 'Username', true, ['help' => 'Use "sandbox" to send through the test sandbox.']),
            ProviderField::secret('api_key', 'API key'),
            ProviderField::text('from_number', 'Sender ID or short code', false),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['username', 'api_key']);

        $response = ProviderRequestException::check(
            $this->client($config)->asForm()->post($this->baseUrl($config).'/version1/messaging', array_filter([
                'username' => $config['username'],
                'to' => $to,
                'message' => $message,
                'from' => $config['from_number'] ?? null,
            ])),
            $this->label(),
        );

        $recipient = (array) $response->json('SMSMessageData.Recipients.0', []);

        if (($recipient['status'] ?? null) !== 'Success') {
            throw new ProviderRequestException($this->label().' refused the message: '
                .($recipient['status'] ?? $response->json('SMSMessageData.Message') ?? 'unknown error'));
        }

        return $recipient['messageId'] ?? null;
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['username', 'api_key']);

        ProviderRequestException::check(
            $this->client($config)->get($this->baseUrl($config).'/version1/user', ['username' => $config['username']]),
            $this->label(),
        );
    }

    private function client(array $config)
    {
        return Http::withHeaders(['apiKey' => $config['api_key']])->acceptJson();
    }

    private function baseUrl(array $config): string
    {
        return $config['username'] === 'sandbox'
            ? 'https://api.sandbox.africastalking.com'
            : 'https://api.africastalking.com';
    }
}
