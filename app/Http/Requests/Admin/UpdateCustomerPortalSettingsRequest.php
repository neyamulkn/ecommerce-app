<?php

namespace App\Http\Requests\Admin;

use App\Services\CommunicationProviderTemplateService;
use App\Services\CustomerPortalSettingsService;
use App\Services\NotificationSettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateCustomerPortalSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // Optional so an older settings screen that does not send it still saves.
            'booking_contact' => ['sometimes', 'array'],
            'booking_contact.whatsapp_enabled' => ['sometimes', 'boolean'],
            'booking_contact.whatsapp_number' => ['nullable', 'string', 'max:30', 'regex:/^\+?[0-9 ()-]{6,30}$/'],
            'booking_contact.call_enabled' => ['sometimes', 'boolean'],
            'booking_contact.phone' => ['nullable', 'string', 'max:30', 'regex:/^\+?[0-9 ()-]{6,30}$/'],
            'booking_contact.whatsapp_message' => ['nullable', 'string', 'max:300'],
            'profile' => ['required', 'array'],
            'profile.require_email_change_verification' => ['required', 'boolean'],
            'profile.require_phone_change_verification' => ['required', 'boolean'],
            'registration' => ['required', 'array'],
            'registration.enabled' => ['required', 'boolean'],
            'registration.require_email_verification' => ['required', 'boolean'],
            'registration.require_phone_verification' => ['required', 'boolean'],
            'registration.allow_guest_checkout' => ['required', 'boolean'],
            'registration.require_admin_approval' => ['required', 'boolean'],
            'registration.default_customer_status' => ['required', Rule::in(['active', 'inactive'])],
            'registration.email_mode' => ['required', Rule::in(['required', 'optional', 'disabled'])],
            'registration.phone_mode' => ['required', Rule::in(['required', 'optional', 'disabled'])],
            'registration.phone_country' => ['required', 'array'],
            'registration.phone_country.allowed_mode' => ['required', Rule::in(['all', 'specific'])],
            'registration.phone_country.default_country' => [
                'nullable',
                'string',
                'size:2',
            ],
            'registration.phone_country.allowed_countries' => ['present', 'array', 'max:250'],
            'registration.phone_country.allowed_countries.*' => [
                'string',
                'size:2',
                'distinct',
            ],
            'authentication' => ['required', 'array'],
            'authentication.password_login_enabled' => ['required', 'boolean'],
            'authentication.password_identifiers' => ['required', 'array'],
            'authentication.password_identifiers.email' => ['required', 'boolean'],
            'authentication.password_identifiers.phone' => ['required', 'boolean'],
            'authentication.otp_login' => ['required', 'array'],
            'authentication.otp_login.enabled' => ['required', 'boolean'],
            'authentication.otp_login.channels' => ['required', 'array'],
            'authentication.otp_login.channels.email' => ['required', 'boolean'],
            'authentication.otp_login.channels.phone' => ['required', 'boolean'],
            'authentication.otp_login.phone_delivery_channels' => ['required', 'array'],
            'authentication.otp_login.phone_delivery_channels.sms' => ['required', 'boolean'],
            'authentication.otp_login.phone_delivery_channels.whatsapp' => ['required', 'boolean'],
            'authentication.otp_login.whatsapp_template_id' => ['nullable', 'integer'],
            'authentication.otp_login.code_length' => ['required', 'integer', 'min:4', 'max:8'],
            'authentication.otp_login.expires_minutes' => ['required', 'integer', 'min:1', 'max:15'],
            'authentication.otp_login.resend_seconds' => ['required', 'integer', 'min:30', 'max:300'],
            'authentication.otp_login.max_attempts' => ['required', 'integer', 'min:3', 'max:10'],
            'authentication.social_login' => ['required', 'array'],
            'authentication.social_login.enabled' => ['required', 'boolean'],
            'authentication.social_login.providers' => ['required', 'array'],
            'authentication.social_login.providers.google' => ['required', 'boolean'],
            'authentication.social_login.providers.facebook' => ['required', 'boolean'],
            'authentication.social_login.credentials' => ['sometimes', 'array'],
            'authentication.social_login.credentials.google' => ['sometimes', 'array'],
            'authentication.social_login.credentials.google.client_id' => ['nullable', 'string', 'max:500'],
            'authentication.social_login.credentials.google.client_secret' => ['nullable', 'string', 'max:2000'],
            'authentication.social_login.credentials.facebook' => ['sometimes', 'array'],
            'authentication.social_login.credentials.facebook.client_id' => ['nullable', 'string', 'max:500'],
            'authentication.social_login.credentials.facebook.client_secret' => ['nullable', 'string', 'max:2000'],
            'authentication.password_rules' => ['required', 'array'],
            'authentication.password_rules.min_length' => [
                'required',
                'integer',
                'min:'.CustomerPortalSettingsService::MIN_PASSWORD_LENGTH,
                'max:'.CustomerPortalSettingsService::MAX_CONFIGURABLE_MIN_PASSWORD_LENGTH,
            ],
            'authentication.password_rules.require_uppercase' => ['required', 'boolean'],
            'authentication.password_rules.require_lowercase' => ['required', 'boolean'],
            'authentication.password_rules.require_number' => ['required', 'boolean'],
            'authentication.password_rules.require_symbol' => ['required', 'boolean'],
            'authentication.login_limit' => ['required', 'array'],
            'authentication.login_limit.max_attempts' => ['required', 'integer', 'min:1', 'max:20'],
            'authentication.login_limit.decay_minutes' => ['required', 'integer', 'min:1', 'max:60'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $passwordEnabled = $this->boolean('authentication.password_login_enabled');
                $socialEnabled = $this->boolean('authentication.social_login.enabled');
                $providers = (array) $this->input('authentication.social_login.providers', []);
                $hasSocialProvider = $socialEnabled && collect($providers)->contains(true);
                $otpEnabled = $this->boolean('authentication.otp_login.enabled');
                $emailProfileVerificationRequired = $this->boolean('profile.require_email_change_verification');
                $phoneVerificationRequired = $this->boolean('registration.require_phone_verification')
                    || $this->boolean('profile.require_phone_change_verification');
                $otpChannels = (array) $this->input('authentication.otp_login.channels', []);
                $phoneDeliveryChannels = (array) $this->input(
                    'authentication.otp_login.phone_delivery_channels',
                    [],
                );
                $passwordIdentifiers = (array) $this->input('authentication.password_identifiers', []);
                $emailMode = (string) $this->input('registration.email_mode');
                $phoneMode = (string) $this->input('registration.phone_mode');
                $phoneCountryMode = (string) $this->input('registration.phone_country.allowed_mode');
                $allowedPhoneCountries = (array) $this->input(
                    'registration.phone_country.allowed_countries',
                    [],
                );
                $usesPhone = $phoneMode !== 'disabled'
                    || ($passwordEnabled && ($passwordIdentifiers['phone'] ?? false))
                    || ($otpEnabled && ($otpChannels['phone'] ?? false));
                $configuredCountries = collect(
                    app(CustomerPortalSettingsService::class)->phoneCountryOptions(),
                )->pluck('country_code')->all();
                $invalidAllowedCountries = array_diff(
                    $allowedPhoneCountries,
                    $configuredCountries,
                );

                if ($invalidAllowedCountries !== []) {
                    $validator->errors()->add(
                        'registration.phone_country.allowed_countries',
                        'Every allowed country must be an active Location with a phone code.',
                    );
                }

                if (! $passwordEnabled && ! $otpEnabled && ! $hasSocialProvider) {
                    $validator->errors()->add(
                        'authentication.password_login_enabled',
                        'Enable password, OTP, or a configured social login method.',
                    );
                }

                if (
                    $emailMode === 'disabled'
                    && $phoneMode === 'disabled'
                    && ($passwordEnabled || $otpEnabled || ! $hasSocialProvider)
                ) {
                    $validator->errors()->add('registration.email_mode', 'Email and phone cannot both be disabled.');
                }

                if ($this->boolean('registration.enabled') && ($passwordEnabled || $otpEnabled)) {
                    $emailLoginAvailable = ($passwordEnabled && ($passwordIdentifiers['email'] ?? false))
                        || ($otpEnabled && ($otpChannels['email'] ?? false));
                    $phoneLoginAvailable = ($passwordEnabled && ($passwordIdentifiers['phone'] ?? false))
                        || ($otpEnabled && ($otpChannels['phone'] ?? false));
                    $requiredLoginAvailable = ($emailMode === 'required' && $emailLoginAvailable)
                        || ($phoneMode === 'required' && $phoneLoginAvailable);
                    $hasRequiredContact = $emailMode === 'required' || $phoneMode === 'required';

                    if ($hasRequiredContact && ! $requiredLoginAvailable) {
                        $validator->errors()->add(
                            'registration.email_mode',
                            'Enable password or OTP login for at least one required registration contact.',
                        );
                    }

                    if (! $hasRequiredContact) {
                        if ($emailMode !== 'disabled' && ! $emailLoginAvailable) {
                            $validator->errors()->add(
                                'registration.email_mode',
                                'Email is optional and may be the customer’s only contact. Enable email password or OTP login.',
                            );
                        }

                        if ($phoneMode !== 'disabled' && ! $phoneLoginAvailable) {
                            $validator->errors()->add(
                                'registration.phone_mode',
                                'Phone is optional and may be the customer’s only contact. Enable phone password or OTP login.',
                            );
                        }
                    }
                }

                if ($usesPhone && $phoneCountryMode === 'specific') {
                    if ($allowedPhoneCountries === []) {
                        $validator->errors()->add(
                            'registration.phone_country.allowed_countries',
                            'Select at least one allowed phone country.',
                        );
                    }

                    $defaultCountry = (string) ($this->input(
                        'registration.phone_country.default_country',
                    ) ?: app(CustomerPortalSettingsService::class)->siteDefaultCountryCode());

                    if (! in_array($defaultCountry, $allowedPhoneCountries, true)) {
                        $validator->errors()->add(
                            'registration.phone_country.default_country',
                            'The default phone country must also be included in the allowed countries.',
                        );
                    }
                }

                if ($usesPhone) {
                    $defaultCountry = (string) ($this->input(
                        'registration.phone_country.default_country',
                    ) ?: app(CustomerPortalSettingsService::class)->siteDefaultCountryCode());
                    if (! in_array($defaultCountry, $configuredCountries, true)) {
                        $validator->errors()->add(
                            'registration.phone_country.default_country',
                            'The default country must be an active Location with a phone code.',
                        );
                    }
                }

                if ($this->boolean('registration.require_email_verification') && $emailMode !== 'required') {
                    $validator->errors()->add('registration.email_mode', 'Email must be required when email verification is enabled.');
                }

                if ($this->boolean('registration.require_phone_verification') && $phoneMode === 'disabled') {
                    $validator->errors()->add('registration.phone_mode', 'Phone cannot be disabled while phone verification is enabled.');
                }

                if (
                    $this->boolean('registration.require_email_verification')
                    && ! $this->boolean('profile.require_email_change_verification')
                ) {
                    $validator->errors()->add('profile.require_email_change_verification', 'Email change verification is required while customer email verification is enabled.');
                }

                if (
                    $this->boolean('registration.require_phone_verification')
                    && ! $this->boolean('profile.require_phone_change_verification')
                ) {
                    $validator->errors()->add('profile.require_phone_change_verification', 'Phone change verification is required while customer phone verification is enabled.');
                }

                if ($passwordEnabled && ! collect($passwordIdentifiers)->contains(true)) {
                    $validator->errors()->add('authentication.password_identifiers', 'Enable email or phone for password login.');
                }

                if ($passwordEnabled && ($passwordIdentifiers['email'] ?? false) && $emailMode === 'disabled') {
                    $validator->errors()->add(
                        'authentication.password_identifiers.email',
                        'Email password login requires email registration.',
                    );
                }

                if ($passwordEnabled && ($passwordIdentifiers['phone'] ?? false) && $phoneMode === 'disabled') {
                    $validator->errors()->add(
                        'authentication.password_identifiers.phone',
                        'Phone password login requires phone registration.',
                    );
                }

                if ($otpEnabled && ! collect($otpChannels)->contains(true)) {
                    $validator->errors()->add('authentication.otp_login.channels', 'Enable email OTP or phone OTP.');
                }

                $communication = app(NotificationSettingsService::class);
                if (($otpEnabled && ($otpChannels['email'] ?? false))
                    || ($emailProfileVerificationRequired && $emailMode !== 'disabled')
                ) {
                    if ($emailMode === 'disabled') {
                        $validator->errors()->add('authentication.otp_login.channels.email', 'Email OTP requires email registration.');
                    }
                    if (! $communication->isChannelConfigured('email')) {
                        $validator->errors()->add('authentication.otp_login.channels.email', 'Configure an email sender under Communication settings first.');
                    }
                }

                if (($otpEnabled && ($otpChannels['phone'] ?? false)) || ($phoneVerificationRequired && $phoneMode !== 'disabled')) {
                    if ($phoneMode === 'disabled') {
                        $validator->errors()->add('authentication.otp_login.channels.phone', 'Phone OTP requires phone registration.');
                    }

                    $smsEnabled = (bool) ($phoneDeliveryChannels['sms'] ?? false);
                    $whatsAppEnabled = (bool) ($phoneDeliveryChannels['whatsapp'] ?? false);

                    if (! $smsEnabled && ! $whatsAppEnabled) {
                        $validator->errors()->add(
                            'authentication.otp_login.phone_delivery_channels',
                            'Enable SMS or WhatsApp for phone OTP delivery.',
                        );
                    }

                    if ($smsEnabled && ! $communication->isChannelConfigured('sms')) {
                        $validator->errors()->add(
                            'authentication.otp_login.phone_delivery_channels.sms',
                            'Configure an SMS sender under Communication settings first.',
                        );
                    }

                    if ($whatsAppEnabled) {
                        if (! $communication->isChannelConfigured('whatsapp')) {
                            $validator->errors()->add(
                                'authentication.otp_login.phone_delivery_channels.whatsapp',
                                'Configure a WhatsApp sender under Communication settings first.',
                            );
                        }

                        $templateId = (int) $this->input(
                            'authentication.otp_login.whatsapp_template_id',
                            0,
                        );
                        $template = $templateId > 0
                            ? app(CommunicationProviderTemplateService::class)
                                ->resolveApprovedById($templateId, 'authentication')
                            : null;

                        if (! $template || ! $template->account?->is_active) {
                            $validator->errors()->add(
                                'authentication.otp_login.whatsapp_template_id',
                                'Choose an approved Authentication template from an active WhatsApp account.',
                            );
                        }
                    }
                }

                if ($socialEnabled) {
                    $settings = app(CustomerPortalSettingsService::class);
                    $credentials = (array) $this->input('authentication.social_login.credentials', []);

                    foreach (['google', 'facebook'] as $provider) {
                        if (($providers[$provider] ?? false) && ! $settings->socialProviderConfigured(
                            $provider,
                            (array) ($credentials[$provider] ?? []),
                        )) {
                            $validator->errors()->add(
                                "authentication.social_login.providers.{$provider}",
                                ucfirst($provider).' Client ID and Client Secret are required.',
                            );
                        }
                    }
                }
            },
        ];
    }

    protected function prepareForValidation(): void
    {
        $saved = (array) data_get(
            app(CustomerPortalSettingsService::class)->all(),
            'registration.phone_country',
            [],
        );
        $phoneCountry = array_replace(
            [
                'allowed_mode' => 'all',
                'default_country' => null,
                'allowed_countries' => [],
            ],
            $saved,
            (array) $this->input('registration.phone_country', []),
        );
        $defaultCountry = strtoupper(trim((string) ($phoneCountry['default_country'] ?? '')));
        $allowedCountries = collect((array) ($phoneCountry['allowed_countries'] ?? []))
            ->map(fn (mixed $country): string => strtoupper(trim((string) $country)))
            ->filter()
            ->unique()
            ->values()
            ->all();
        $authentication = (array) $this->input('authentication', []);
        $socialLogin = (array) ($authentication['social_login'] ?? []);
        $socialProviders = (array) ($socialLogin['providers'] ?? []);
        $socialLogin['enabled'] = collect($socialProviders)->contains(true);
        $authentication['social_login'] = $socialLogin;

        $this->merge([
            'registration' => array_replace_recursive(
                (array) $this->input('registration', []),
                ['phone_country' => [
                    'allowed_mode' => $phoneCountry['allowed_mode'],
                    'default_country' => $defaultCountry !== '' ? $defaultCountry : null,
                    'allowed_countries' => $allowedCountries,
                ]],
            ),
            'authentication' => $authentication,
        ]);
    }
}
