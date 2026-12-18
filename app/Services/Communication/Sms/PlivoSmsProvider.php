<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class PlivoSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'plivo';
    }

    public function label(): string
    {
        return 'Plivo';
    }

    public function description(): string
    {
        return 'Global SMS, often lower cost for North America and India.';
    }

    public function docsUrl(): ?string
    {
        return 'https://console.plivo.com/dashboard/';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('auth_id', 'Auth ID', true),
            ProviderField::secret('auth_token', 'Auth token'),
            ProviderField::text('from_number', 'From', true, ['placeholder' => '14155550123 or MyBrand']),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['auth_id', 'auth_token', 'from_number']);

        $response = Http::withBasicAuth($config['auth_id'], $config['auth_token'])
            ->post("https://api.plivo.com/v1/Account/{$config['auth_id']}/Message/", [
                'src' => $config['from_number'],
                'dst' => $this->digits($to),
                'text' => $message,
            ]);

        return ProviderRequestException::check($response, $this->label())->json('message_uuid.0');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['auth_id', 'auth_token', 'from_number']);

        ProviderRequestException::check(
            Http::withBasicAuth($config['auth_id'], $config['auth_token'])
                ->get("https://api.plivo.com/v1/Account/{$config['auth_id']}/"),
            $this->label(),
        );
    }
}
