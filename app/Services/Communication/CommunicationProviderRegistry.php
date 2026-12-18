<?php

namespace App\Services\Communication;

use App\Services\Communication\Contracts\CommunicationProvider;
use App\Services\Communication\Contracts\EmailProvider;
use App\Services\Communication\Contracts\SmsProvider;

/**
 * Every email and SMS provider an account can use. To support a new provider, write a
 * class for it and add it to the list here; the admin form and validation follow.
 */
class CommunicationProviderRegistry
{
    /** @var array<string, array<int, class-string<CommunicationProvider>>> */
    private const PROVIDERS = [
        'email' => [
            Email\SmtpEmailProvider::class,
            Email\SesEmailProvider::class,
            Email\MailgunEmailProvider::class,
            Email\PostmarkEmailProvider::class,
            Email\SendGridEmailProvider::class,
            Email\ResendEmailProvider::class,
            Email\BrevoEmailProvider::class,
        ],
        'sms' => [
            Sms\TwilioSmsProvider::class,
            Sms\VonageSmsProvider::class,
            Sms\PlivoSmsProvider::class,
            Sms\SinchSmsProvider::class,
            Sms\InfobipSmsProvider::class,
            Sms\TelnyxSmsProvider::class,
            Sms\AwsSnsSmsProvider::class,
            Sms\ClickSendSmsProvider::class,
            Sms\AfricasTalkingSmsProvider::class,
            Sms\CustomHttpSmsProvider::class,
        ],
    ];

    /** @var array<string, array<string, CommunicationProvider>> */
    private array $resolved = [];

    public function supports(string $channel): bool
    {
        return array_key_exists($channel, self::PROVIDERS);
    }

    public function has(string $channel, string $provider): bool
    {
        return array_key_exists($provider, $this->providers($channel));
    }

    public function find(string $channel, string $provider): CommunicationProvider
    {
        return $this->providers($channel)[$provider]
            ?? throw new ProviderRequestException("The {$channel} provider [{$provider}] is not supported.");
    }

    public function email(string $provider): EmailProvider
    {
        return $this->find('email', $provider);
    }

    public function sms(string $provider): SmsProvider
    {
        return $this->find('sms', $provider);
    }

    /** @return array<int, array<string, mixed>> */
    public function fields(string $channel, string $provider): array
    {
        return $this->has($channel, $provider) ? $this->find($channel, $provider)->fields() : [];
    }

    /** Default values the provider's fields declare, for keys the account leaves unset. */
    public function defaults(string $channel, string $provider): array
    {
        return collect($this->fields($channel, $provider))
            ->reject(fn (array $field): bool => $field['secret'] || $field['default'] === null)
            ->mapWithKeys(fn (array $field): array => [$field['key'] => $field['default']])
            ->all();
    }

    /** What the admin form needs to draw each provider's fields. Holds no secrets. */
    public function catalog(): array
    {
        return collect(self::PROVIDERS)
            ->map(fn (array $classes, string $channel): array => collect($this->providers($channel))
                ->map(fn (CommunicationProvider $provider): array => array_filter([
                    'key' => $provider->key(),
                    'label' => $provider->label(),
                    'description' => $provider->description(),
                    'docs_url' => $provider->docsUrl(),
                    'fields' => $provider->fields(),
                    'presets' => method_exists($provider, 'presets') ? $provider->presets() : null,
                ], fn (mixed $value): bool => $value !== null))
                ->values()
                ->all())
            ->all();
    }

    /** @return array<string, CommunicationProvider> keyed by provider key */
    private function providers(string $channel): array
    {
        return $this->resolved[$channel] ??= collect(self::PROVIDERS[$channel] ?? [])
            ->map(fn (string $class): CommunicationProvider => app($class))
            ->keyBy(fn (CommunicationProvider $provider): string => $provider->key())
            ->all();
    }
}
