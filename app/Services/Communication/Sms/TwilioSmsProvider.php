<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Http;

class TwilioSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'twilio';
    }

    public function label(): string
    {
        return 'Twilio';
    }

    public function description(): string
    {
        return 'Global SMS in 180+ countries.';
    }

    public function docsUrl(): ?string
    {
        return 'https://console.twilio.com';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('account_sid', 'Account SID', true, ['placeholder' => 'AC...']),
            ProviderField::secret('auth_token', 'Auth token'),
            ProviderField::text('from_number', 'From', true, [
                'placeholder' => '+14155550123',
                'help' => 'A Twilio number, an alphanumeric sender ID, or a Messaging Service SID (MG...).',
            ]),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['account_sid', 'auth_token', 'from_number']);
        $from = (string) $config['from_number'];
        $sender = preg_match('/^MG[0-9a-f]{32}$/i', $from) === 1
            ? ['MessagingServiceSid' => $from]
            : ['From' => $from];

        $response = Http::asForm()
            ->withBasicAuth($config['account_sid'], $config['auth_token'])
            ->post("https://api.twilio.com/2010-04-01/Accounts/{$config['account_sid']}/Messages.json", [
                ...$sender,
                'To' => $to,
                'Body' => $message,
            ]);

        return ProviderRequestException::check($response, $this->label())->json('sid');
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['account_sid', 'auth_token', 'from_number']);

        ProviderRequestException::check(
            Http::withBasicAuth($config['account_sid'], $config['auth_token'])
                ->get("https://api.twilio.com/2010-04-01/Accounts/{$config['account_sid']}.json"),
            $this->label(),
        );
    }
}
