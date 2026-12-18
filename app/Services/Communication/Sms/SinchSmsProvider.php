<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class SinchSmsProvider extends AbstractSmsProvider
{
    private const REGIONS = ['us' => 'United States', 'eu' => 'Europe', 'au' => 'Australia', 'br' => 'Brazil', 'ca' => 'Canada'];

    public function key(): string
    {
        return 'sinch';
    }

    public function label(): string
    {
        return 'Sinch';
    }

    public function description(): string
    {
        return 'Global carrier-grade SMS.';
    }

    public function docsUrl(): ?string
    {
        return 'https://dashboard.sinch.com/sms/api/rest';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('service_plan_id', 'Service plan ID', true),
            ProviderField::secret('api_token', 'API token'),
            ProviderField::text('from_number', 'From', true, ['placeholder' => '+14155550123 or MyBrand']),
            ProviderField::select('region', 'Region', self::REGIONS, 'us'),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['service_plan_id', 'api_token', 'from_number']);

        $response = Http::withToken($config['api_token'])->post($this->baseUrl($config).'/batches', [
            'from' => $config['from_number'],
            'to' => [$this->digits($to)],
            'body' => $message,
        ]);

        return ProviderRequestException::check($response, $this->label())->json('id');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['service_plan_id', 'api_token', 'from_number']);

        ProviderRequestException::check(
            Http::withToken($config['api_token'])->get($this->baseUrl($config).'/batches', ['page_size' => 1]),
            $this->label(),
        );
    }

    private function baseUrl(array $config): string
    {
        $region = array_key_exists($config['region'] ?? '', self::REGIONS) ? $config['region'] : 'us';

        return "https://{$region}.sms.api.sinch.com/xms/v1/".rawurlencode((string) $config['service_plan_id']);
    }
}
