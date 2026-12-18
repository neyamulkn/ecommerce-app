<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Http;

/**
 * Any SMS gateway with a plain HTTP API. Most local and regional gateways take a URL with
 * an API key, number and message, so the admin describes the request instead of us writing
 * a class for every gateway.
 */
class CustomHttpSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'custom_http';
    }

    public function label(): string
    {
        return 'Other gateway (HTTP API)';
    }

    public function description(): string
    {
        return 'Connect any local or regional SMS gateway that has an HTTP API.';
    }

    public function docsUrl(): ?string
    {
        return null;
    }

    public function fields(): array
    {
        $placeholders = 'Placeholders: {to} (+14155550123), {to_digits} (14155550123), {message}, {from}, {api_key}.';

        return [
            ProviderField::text('url', 'Request URL', true, [
                'placeholder' => 'https://api.your-gateway.com/sms/send',
                'rules' => ['url:http,https'],
            ]),
            ProviderField::select('method', 'Method', ['POST' => 'POST', 'GET' => 'GET'], 'POST'),
            ProviderField::select('body_format', 'POST body', ['form' => 'Form fields', 'json' => 'JSON'], 'form', [
                'show_when' => ['method' => 'POST'],
            ]),
            ProviderField::secret('api_key', 'API key or token', false, ['help' => 'Stored encrypted and used wherever you write {api_key}.']),
            ProviderField::text('from_number', 'Sender ID or number', false),
            ProviderField::textarea('parameters', 'Request parameters', true, [
                'default' => "api_key={api_key}\nto={to_digits}\nmessage={message}\nsender_id={from}",
                'help' => 'One name=value per line. Rename the left side to match your gateway\'s documentation. '.$placeholders,
            ]),
            ProviderField::textarea('headers', 'Headers', false, [
                'placeholder' => 'Authorization: Bearer {api_key}',
                'help' => 'Only if your gateway asks for them. One Name: value per line.',
                'advanced' => true,
            ]),
            ProviderField::text('success_text', 'Success text', false, [
                'help' => 'Text the reply must contain to count as sent, for example "success". Leave blank to accept any 2xx reply.',
                'advanced' => true,
            ]),
            ProviderField::text('message_id_path', 'Message ID path', false, [
                'placeholder' => 'data.message_id',
                'help' => 'Where the message ID sits in a JSON reply.',
                'advanced' => true,
            ]),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->assertConfig($config);
        $values = [
            '{to}' => $to,
            '{to_digits}' => $this->digits($to),
            '{message}' => $message,
            '{from}' => (string) ($config['from_number'] ?? ''),
            '{api_key}' => (string) ($config['api_key'] ?? ''),
        ];
        $parameters = $this->pairs((string) $config['parameters'], '=', $values);
        $request = Http::withHeaders($this->pairs((string) ($config['headers'] ?? ''), ':', $values));
        $url = (string) $config['url'];

        $response = match (true) {
            ($config['method'] ?? 'POST') === 'GET' => $request->get($url, $parameters),
            ($config['body_format'] ?? 'form') === 'json' => $request->asJson()->post($url, $parameters),
            default => $request->asForm()->post($url, $parameters),
        };

        ProviderRequestException::check($response, 'SMS gateway');
        $successText = trim((string) ($config['success_text'] ?? ''));

        if ($successText !== '' && ! str_contains(mb_strtolower($response->body()), mb_strtolower($successText))) {
            throw new ProviderRequestException('SMS gateway did not confirm the message: '.mb_substr(trim($response->body()), 0, 500));
        }

        $path = trim((string) ($config['message_id_path'] ?? ''));
        $id = $path !== '' ? Arr::get((array) $response->json(), $path) : null;

        return is_scalar($id) ? (string) $id : null;
    }

    /** The gateway cannot be checked without sending, so only the settings are checked here. */
    public function verify(array $config): void
    {
        $this->assertConfig($config);
    }

    private function assertConfig(array $config): void
    {
        $this->requireConfig($config, ['url', 'parameters']);

        if (! preg_match('#^https?://#i', (string) $config['url']) || ! filter_var($config['url'], FILTER_VALIDATE_URL)) {
            throw new ProviderRequestException('The request URL must start with http:// or https://.');
        }

        if (! str_contains((string) $config['parameters'], '{message}') || ! preg_match('/\{to(_digits)?\}/', (string) $config['parameters'])) {
            throw new ProviderRequestException('Request parameters must include {message} and {to} or {to_digits}.');
        }
    }

    /** @return array<string, string> */
    private function pairs(string $lines, string $separator, array $values): array
    {
        return collect(preg_split('/\r\n|\r|\n/', $lines) ?: [])
            ->map(fn (string $line): string => trim($line))
            ->filter(fn (string $line): bool => str_contains($line, $separator))
            ->mapWithKeys(function (string $line) use ($separator, $values): array {
                [$name, $value] = explode($separator, $line, 2);

                return [trim($name) => strtr(trim($value), $values)];
            })
            ->filter(fn (string $value, string $name): bool => $name !== '')
            ->all();
    }
}
