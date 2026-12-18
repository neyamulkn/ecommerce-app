<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class InfobipSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'infobip';
    }

    public function label(): string
    {
        return 'Infobip';
    }

    public function description(): string
    {
        return 'Global SMS with wide coverage in Africa, the Middle East and Asia.';
    }

    public function docsUrl(): ?string
    {
        return 'https://portal.infobip.com/dev/api-keys';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('base_url', 'API base URL', true, [
                'placeholder' => 'xxxxx.api.infobip.com',
                'help' => 'Shown on your Infobip dashboard home page.',
            ]),
            ProviderField::secret('api_key', 'API key'),
            ProviderField::text('from_number', 'From', true, ['placeholder' => 'MyBrand or 447491163443']),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['base_url', 'api_key', 'from_number']);

        $response = $this->client($config)->post($this->baseUrl($config).'/sms/2/text/advanced', [
            'messages' => [[
                'from' => $config['from_number'],
                'destinations' => [['to' => $this->digits($to)]],
                'text' => $message,
            ]],
        ]);

        return ProviderRequestException::check($response, $this->label())->json('messages.0.messageId');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['base_url', 'api_key', 'from_number']);

        ProviderRequestException::check(
            $this->client($config)->get($this->baseUrl($config).'/account/1/balance'),
            $this->label(),
        );
    }

    private function client(array $config)
    {
        return Http::withHeaders(['Authorization' => 'App '.$config['api_key']])->acceptJson();
    }

    private function baseUrl(array $config): string
    {
        $host = preg_replace('#^https?://#i', '', trim((string) $config['base_url']));

        return 'https://'.rtrim((string) $host, '/');
    }
}
