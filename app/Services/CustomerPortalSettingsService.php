<?php

namespace App\Services;

use App\Models\Location;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Crypt;
use Throwable;

class CustomerPortalSettingsService
{
    public const KEY = 'customer_portal_settings';

    public const MIN_PASSWORD_LENGTH = 6;

    public const DEFAULT_PASSWORD_LENGTH = 8;

    public const MAX_CONFIGURABLE_MIN_PASSWORD_LENGTH = 24;

    private ?array $resolvedSettings = null;

    private ?array $resolvedPhoneCountries = null;

    private ?string $resolvedSiteDefaultCountry = null;

    public const DEFAULTS = [
        // How customers reach us from an order's page. Empty numbers use the site's WhatsApp and phone numbers.
        'booking_contact' => [
            'whatsapp_enabled' => true,
            'whatsapp_number' => '',
            'call_enabled' => true,
            'phone' => '',
            'whatsapp_message' => 'Hello, I need help with my order {order_number}.',
        ],
        'profile' => [
            'require_email_change_verification' => true,
            'require_phone_change_verification' => true,
        ],
        'registration' => [
            'enabled' => true,
            'require_email_verification' => false,
            'require_phone_verification' => false,
            'allow_guest_checkout' => true,
            'require_admin_approval' => false,
            'default_customer_status' => 'active',
            'email_mode' => 'required',
            'phone_mode' => 'optional',
            'phone_country' => [
                'allowed_mode' => 'all',
                'default_country' => null,
                'allowed_countries' => [],
            ],
        ],
        'authentication' => [
            'password_login_enabled' => true,
            'password_identifiers' => [
                'email' => true,
                'phone' => false,
            ],
            'otp_login' => [
                'enabled' => false,
                'channels' => [
                    'email' => true,
                    'phone' => false,
                ],
                'phone_delivery_channels' => [
                    'sms' => true,
                    'whatsapp' => false,
                ],
                'whatsapp_template_id' => null,
                'code_length' => 6,
                'expires_minutes' => 5,
                'resend_seconds' => 60,
                'max_attempts' => 5,
            ],
            'social_login' => [
                'enabled' => false,
                'providers' => [
                    'google' => false,
                    'facebook' => false,
                ],
            ],
            'password_rules' => [
                'min_length' => self::DEFAULT_PASSWORD_LENGTH,
                'require_uppercase' => false,
                'require_lowercase' => false,
                'require_number' => false,
                'require_symbol' => false,
            ],
            'login_limit' => [
                'max_attempts' => 5,
                'decay_minutes' => 1,
            ],
        ],
    ];

    public function all(): array
    {
        $settings = $this->storedSettings();
        Arr::forget($settings, 'authentication.social_login.credentials');

        return $settings;
    }

    private function storedSettings(): array
    {
        if ($this->resolvedSettings !== null) {
            return $this->resolvedSettings;
        }

        $saved = site_settings(self::KEY, [], null, true);
        $saved = is_array($saved) ? $saved : [];

        return $this->resolvedSettings = array_replace_recursive(self::DEFAULTS, $saved);
    }

    public function update(array $settings): array
    {
        $stored = $this->storedSettings();
        $credentialInput = (array) data_get($settings, 'authentication.social_login.credentials', []);
        Arr::forget($settings, 'authentication.social_login.credentials');
        $updated = array_replace_recursive($stored, $settings);
        data_set(
            $updated,
            'registration.phone_country.allowed_countries',
            array_values((array) data_get(
                $settings,
                'registration.phone_country.allowed_countries',
                [],
            )),
        );

        foreach (['google', 'facebook'] as $provider) {
            $credentials = (array) ($credentialInput[$provider] ?? []);
            $clientId = trim((string) ($credentials['client_id'] ?? ''));
            $clientSecret = trim((string) ($credentials['client_secret'] ?? ''));

            if ($clientId !== '') {
                data_set($updated, "authentication.social_login.credentials.{$provider}.client_id", $clientId);
            }

            if ($clientSecret !== '') {
                data_set(
                    $updated,
                    "authentication.social_login.credentials.{$provider}.client_secret",
                    Crypt::encryptString($clientSecret),
                );
            }
        }

        SiteSettingService::updateOrCreate(self::KEY, $updated);
        SiteSettingService::forgetCache(self::KEY);
        $this->resolvedSettings = null;

        return $this->all();
    }

    public function requiresEmailVerification(): bool
    {
        return (bool) data_get($this->all(), 'registration.require_email_verification', true);
    }

    public function requiresPhoneVerification(): bool
    {
        return (bool) data_get($this->all(), 'registration.require_phone_verification', false);
    }

    public function requiresContactChangeVerification(string $type): bool
    {
        abort_unless(in_array($type, ['email', 'phone'], true), 422);

        if ($type === 'email' && $this->requiresEmailVerification()) {
            return true;
        }

        if ($type === 'phone' && $this->requiresPhoneVerification()) {
            return true;
        }

        return (bool) data_get(
            $this->all(),
            "profile.require_{$type}_change_verification",
            true,
        );
    }

    public function registrationEnabled(): bool
    {
        return (bool) data_get($this->all(), 'registration.enabled', true);
    }

    public function allowsGuestCheckout(): bool
    {
        return (bool) data_get($this->all(), 'registration.allow_guest_checkout', true);
    }

    public function requiresAdminApproval(): bool
    {
        return (bool) data_get($this->all(), 'registration.require_admin_approval', false);
    }

    public function registrationStatus(): string
    {
        if ($this->requiresAdminApproval()) {
            return 'pending';
        }

        $status = (string) data_get($this->all(), 'registration.default_customer_status', 'active');

        return in_array($status, ['active', 'inactive'], true) ? $status : 'active';
    }

    public function passwordLoginEnabled(): bool
    {
        return (bool) data_get($this->all(), 'authentication.password_login_enabled', true);
    }

    public function registrationFieldMode(string $field): string
    {
        $mode = (string) data_get($this->all(), "registration.{$field}_mode", $field === 'email' ? 'required' : 'optional');

        return in_array($mode, ['required', 'optional', 'disabled'], true) ? $mode : 'optional';
    }

    public function phoneCountryMode(): string
    {
        $mode = (string) data_get($this->all(), 'registration.phone_country.allowed_mode', 'all');

        return in_array($mode, ['all', 'specific'], true) ? $mode : 'all';
    }

    public function siteDefaultCountryCode(): string
    {
        if ($this->resolvedSiteDefaultCountry !== null) {
            return $this->resolvedSiteDefaultCountry;
        }

        $country = strtoupper(trim((string) site_settings(
            'site_settings.default_country',
            'BD',
            null,
            true,
        )));

        return $this->resolvedSiteDefaultCountry = $country !== '' ? $country : 'BD';
    }

    public function phoneDefaultCountryCode(): string
    {
        $override = strtoupper(trim((string) data_get(
            $this->all(),
            'registration.phone_country.default_country',
            '',
        )));

        return $override !== '' ? $override : $this->siteDefaultCountryCode();
    }

    public function allowedPhoneCountryCodes(): array
    {
        return collect((array) data_get(
            $this->all(),
            'registration.phone_country.allowed_countries',
            [],
        ))
            ->map(fn (mixed $code): string => strtoupper(trim((string) $code)))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    public function phoneCountryOptions(bool $allowedOnly = false): array
    {
        if ($this->resolvedPhoneCountries === null) {
            $this->resolvedPhoneCountries = Location::query()
                ->where('type', Location::TYPE_COUNTRY)
                ->where('status', true)
                ->whereNotNull('country_code')
                ->whereNotNull('phone_code')
                ->where('phone_code', '!=', '')
                ->orderBy('name')
                ->get(['id', 'name', 'country_code', 'phone_code', 'image'])
                ->map(fn (Location $country): array => [
                    'id' => $country->id,
                    'name' => $country->name,
                    'country_code' => strtoupper(trim((string) $country->country_code)),
                    'phone_code' => $this->normalizePhoneCode((string) $country->phone_code),
                    'image' => $country->image,
                ])
                ->filter(fn (array $country): bool => $country['country_code'] !== '' && $country['phone_code'] !== '')
                ->unique('country_code')
                ->values()
                ->all();
        }

        if (! $allowedOnly || $this->phoneCountryMode() === 'all') {
            return $this->resolvedPhoneCountries;
        }

        $allowed = array_flip($this->allowedPhoneCountryCodes());

        return array_values(array_filter(
            $this->resolvedPhoneCountries,
            fn (array $country): bool => isset($allowed[$country['country_code']]),
        ));
    }

    public function passwordIdentifierAllowed(string $type): bool
    {
        return in_array($type, ['email', 'phone'], true)
            && (bool) data_get($this->all(), "authentication.password_identifiers.{$type}", $type === 'email');
    }

    public function otpLoginEnabled(): bool
    {
        return (bool) data_get($this->all(), 'authentication.otp_login.enabled', false);
    }

    public function otpChannelEnabled(string $channel): bool
    {
        return $this->otpLoginEnabled()
            && in_array($channel, ['email', 'phone'], true)
            && (bool) data_get($this->all(), "authentication.otp_login.channels.{$channel}", false);
    }

    public function phoneOtpDeliveryChannels(): array
    {
        return collect(['sms', 'whatsapp'])
            ->filter(fn (string $channel): bool => (bool) data_get(
                $this->all(),
                "authentication.otp_login.phone_delivery_channels.{$channel}",
                $channel === 'sms',
            ))
            ->values()
            ->all();
    }

    public function whatsAppOtpTemplateId(): ?int
    {
        $id = (int) data_get(
            $this->all(),
            'authentication.otp_login.whatsapp_template_id',
            0,
        );

        return $id > 0 ? $id : null;
    }

    public function otpCodeLength(): int
    {
        return max(4, min(8, (int) data_get($this->all(), 'authentication.otp_login.code_length', 6)));
    }

    public function otpExpiresMinutes(): int
    {
        return max(1, min(15, (int) data_get($this->all(), 'authentication.otp_login.expires_minutes', 5)));
    }

    public function otpResendSeconds(): int
    {
        return max(30, min(300, (int) data_get($this->all(), 'authentication.otp_login.resend_seconds', 60)));
    }

    public function otpMaxAttempts(): int
    {
        return max(3, min(10, (int) data_get($this->all(), 'authentication.otp_login.max_attempts', 5)));
    }

    public function passwordValidationRules(): array
    {
        $settings = (array) data_get($this->all(), 'authentication.password_rules', []);
        $rules = [
            'string',
            'min:'.max(
                self::MIN_PASSWORD_LENGTH,
                min(
                    self::MAX_CONFIGURABLE_MIN_PASSWORD_LENGTH,
                    (int) ($settings['min_length'] ?? self::DEFAULT_PASSWORD_LENGTH),
                ),
            ),
            'max:128',
            function (string $attribute, mixed $value, Closure $fail): void {
                if ((string) $value !== trim((string) $value)) {
                    $fail('The password cannot start or end with a space.');
                }
            },
        ];

        if ((bool) ($settings['require_uppercase'] ?? false)) {
            $rules[] = function (string $attribute, mixed $value, Closure $fail): void {
                if (! preg_match('/[A-Z]/', (string) $value)) {
                    $fail('The password must contain at least one uppercase letter.');
                }
            };
        }
        if ((bool) ($settings['require_lowercase'] ?? true)) {
            $rules[] = function (string $attribute, mixed $value, Closure $fail): void {
                if (! preg_match('/[a-z]/', (string) $value)) {
                    $fail('The password must contain at least one lowercase letter.');
                }
            };
        }
        if ((bool) ($settings['require_number'] ?? true)) {
            $rules[] = function (string $attribute, mixed $value, Closure $fail): void {
                if (! preg_match('/[0-9]/', (string) $value)) {
                    $fail('The password must contain at least one number.');
                }
            };
        }
        if ((bool) ($settings['require_symbol'] ?? false)) {
            $rules[] = function (string $attribute, mixed $value, Closure $fail): void {
                if (! preg_match('/[^A-Za-z0-9\s]/u', (string) $value)) {
                    $fail('The password must contain at least one symbol.');
                }
            };
        }

        return $rules;
    }

    public function loginMaxAttempts(): int
    {
        return max(1, min(20, (int) data_get($this->all(), 'authentication.login_limit.max_attempts', 5)));
    }

    public function loginDecayMinutes(): int
    {
        return max(1, min(60, (int) data_get($this->all(), 'authentication.login_limit.decay_minutes', 1)));
    }

    public function publicConfig(): array
    {
        $settings = $this->all();
        $otpLogin = (array) data_get($settings, 'authentication.otp_login', []);
        Arr::forget($otpLogin, 'whatsapp_template_id');
        $registration = Arr::only((array) ($settings['registration'] ?? []), [
            'enabled',
            'require_email_verification',
            'require_phone_verification',
            'allow_guest_checkout',
            'require_admin_approval',
            'email_mode',
            'phone_mode',
        ]);
        $usesPhone = $this->registrationFieldMode('phone') !== 'disabled'
            || $this->passwordIdentifierAllowed('phone')
            || $this->otpChannelEnabled('phone');
        $registration['phone_country'] = [
            'allowed_mode' => $this->phoneCountryMode(),
            'default_country' => $this->phoneDefaultCountryCode(),
            'site_default_country' => $this->siteDefaultCountryCode(),
            'countries' => $usesPhone ? $this->phoneCountryOptions(true) : [],
        ];

        return [
            'profile' => Arr::only((array) ($settings['profile'] ?? []), [
                'require_email_change_verification',
                'require_phone_change_verification',
            ]),
            'registration' => $registration,
            'authentication' => [
                'password_login_enabled' => (bool) data_get($settings, 'authentication.password_login_enabled', true),
                'password_identifiers' => (array) data_get($settings, 'authentication.password_identifiers', []),
                'otp_login' => $otpLogin,
                'social_login' => [
                    'enabled' => (bool) data_get($settings, 'authentication.social_login.enabled', false),
                    'providers' => collect(['google', 'facebook'])->mapWithKeys(fn (string $provider): array => [
                        $provider => [
                            'enabled' => (bool) data_get($settings, "authentication.social_login.providers.{$provider}", false),
                            'configured' => $this->socialProviderConfigured($provider),
                        ],
                    ])->all(),
                ],
                'password_rules' => (array) data_get($settings, 'authentication.password_rules', []),
            ],
            'booking_contact' => Arr::only((array) ($settings['booking_contact'] ?? []), [
                'whatsapp_enabled',
                'whatsapp_number',
                'call_enabled',
                'phone',
                'whatsapp_message',
            ]),
        ];
    }

    public function socialProviderConfigured(string $provider, array $overrides = []): bool
    {
        $config = $this->socialProviderRuntimeConfig($provider, $overrides);

        return filled($config['client_id'])
            && filled($config['client_secret'])
            && filled($config['redirect']);
    }

    public function socialProviderConfiguration(): array
    {
        return collect(['google', 'facebook'])->mapWithKeys(function (string $provider): array {
            $config = $this->socialProviderRuntimeConfig($provider);

            return [$provider => [
                'configured' => $this->socialProviderConfigured($provider),
                'client_id' => $config['client_id'],
                'client_secret_configured' => filled($config['client_secret']),
                'redirect_uri' => $config['redirect'],
            ]];
        })->all();
    }

    public function socialProviderRuntimeConfig(string $provider, array $overrides = []): array
    {
        abort_unless(in_array($provider, ['google', 'facebook'], true), 404);

        $stored = (array) data_get(
            $this->storedSettings(),
            "authentication.social_login.credentials.{$provider}",
            [],
        );
        $storedSecret = $this->decryptStoredSecret((string) ($stored['client_secret'] ?? ''));

        return [
            'client_id' => $this->firstFilled(
                $overrides['client_id'] ?? null,
                $stored['client_id'] ?? null,
                config("services.{$provider}.client_id"),
            ),
            'client_secret' => $this->firstFilled(
                $overrides['client_secret'] ?? null,
                $storedSecret,
                config("services.{$provider}.client_secret"),
            ),
            'redirect' => $this->firstFilled(
                config("services.{$provider}.redirect"),
                route('customer.social.callback', ['provider' => $provider]),
            ),
        ];
    }

    private function decryptStoredSecret(string $value): string
    {
        if ($value === '') {
            return '';
        }

        try {
            return Crypt::decryptString($value);
        } catch (Throwable) {
            return '';
        }
    }

    private function firstFilled(mixed ...$values): string
    {
        foreach ($values as $value) {
            $value = trim((string) $value);

            if ($value !== '') {
                return $value;
            }
        }

        return '';
    }

    private function normalizePhoneCode(string $phoneCode): string
    {
        $digits = preg_replace('/\D/', '', $phoneCode);

        return $digits !== '' ? '+'.$digits : '';
    }
}
