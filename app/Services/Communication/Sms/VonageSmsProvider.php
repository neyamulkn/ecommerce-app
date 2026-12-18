<?php

namespace App\Services\Communication\Sms;

use App\Exceptions\RetryableDeliveryException;
use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class VonageSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'vonage';
    }

    public function label(): string
    {
        return 'Vonage (Nexmo)';
    }

    public function description(): string
    {
        return 'Global SMS with strong coverage in Europe and Asia.';
    }

    public function docsUrl(): ?string
    {
        return 'https://dashboard.nexmo.com/settings';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('api_key', 'API key', true),
            ProviderField::secret('api_secret', 'API secret'),
            ProviderField::text('from_number', 'From', true, [
                'placeholder' => '14155550123 or MyBrand',
                'help' => 'A Vonage number or an alphanumeric sender ID where your country allows it.',
            ]),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['api_key', 'api_secret', 'from_number']);

        $response = ProviderRequestException::check(Http::asForm()->post('https://rest.nexmo.com/sms/json', array_filter([
            'api_key' => $config['api_key'],
            'api_secret' => $config['api_secret'],
            'from' => $config['from_number'],
            'to' => $this->digits($to),
            'text' => $message,
            'type' => mb_check_encoding($message, 'ASCII') ? null : 'unicode',
        ])), $this->label());

        $result = (array) $response->json('messages.0', []);
        $status = (string) ($result['status'] ?? '');

        if ($status === '0') {
            return $result['message-id'] ?? null;
        }

        $error = $this->label().' refused the message: '.($result['error-text'] ?? 'unknown error');

        // Status 1 is Vonage's throttle response.
        throw $status === '1' ? new RetryableDeliveryException($error) : new ProviderRequestException($error);
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['api_key', 'api_secret', 'from_number']);

        ProviderRequestException::check(Http::get('https://rest.nexmo.com/account/get-balance', [
            'api_key' => $config['api_key'],
            'api_secret' => $config['api_secret'],
        ]), $this->label());
    }
}
