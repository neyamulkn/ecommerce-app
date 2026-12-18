<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class TelnyxSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'telnyx';
    }

    public function label(): string
    {
        return 'Telnyx';
    }

    public function description(): string
    {
        return 'Global SMS on Telnyx’s own carrier network.';
    }

    public function docsUrl(): ?string
    {
        return 'https://portal.telnyx.com/#/app/api-keys';
    }

    public function fields(): array
    {
        return [
            ProviderField::secret('api_key', 'API key'),
            ProviderField::text('from_number', 'From', true, ['placeholder' => '+14155550123']),
            ProviderField::text('messaging_profile_id', 'Messaging profile ID', false, [
                'help' => 'Needed only when sending from an alphanumeric sender ID.',
                'advanced' => true,
            ]),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['api_key', 'from_number']);

        $response = Http::withToken($config['api_key'])->post('https://api.telnyx.com/v2/messages', array_filter([
            'from' => $config['from_number'],
            'to' => $to,
            'text' => $message,
            'messaging_profile_id' => $config['messaging_profile_id'] ?? null,
        ]));

        return ProviderRequestException::check($response, $this->label())->json('data.id');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['api_key', 'from_number']);

        ProviderRequestException::check(
            Http::withToken($config['api_key'])->get('https://api.telnyx.com/v2/balance'),
            $this->label(),
        );
    }
}
