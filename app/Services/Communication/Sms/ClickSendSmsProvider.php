<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class ClickSendSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'clicksend';
    }

    public function label(): string
    {
        return 'ClickSend';
    }

    public function description(): string
    {
        return 'Global SMS, popular in Australia, the UK and the US.';
    }

    public function docsUrl(): ?string
    {
        return 'https://dashboard.clicksend.com/account/subaccounts';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('username', 'Username', true),
            ProviderField::secret('api_key', 'API key'),
            ProviderField::text('from_number', 'From', false, [
                'placeholder' => 'MyBrand',
                'help' => 'Leave blank to use a ClickSend shared number.',
            ]),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['username', 'api_key']);

        $response = ProviderRequestException::check(
            Http::withBasicAuth($config['username'], $config['api_key'])->post('https://rest.clicksend.com/v3/sms/send', [
                'messages' => [array_filter([
                    'to' => $to,
                    'body' => $message,
                    'from' => $config['from_number'] ?? null,
                    'source' => 'laravel',
                ])],
            ]),
            $this->label(),
        );

        $result = (array) $response->json('data.messages.0', []);

        if (($result['status'] ?? null) !== 'SUCCESS') {
            throw new ProviderRequestException($this->label().' refused the message: '.($result['status'] ?? 'unknown error'));
        }

        return $result['message_id'] ?? null;
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['username', 'api_key']);

        ProviderRequestException::check(
            Http::withBasicAuth($config['username'], $config['api_key'])->get('https://rest.clicksend.com/v3/account'),
            $this->label(),
        );
    }
}
