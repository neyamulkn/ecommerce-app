<?php

namespace App\Http\Requests\Admin\Communication;

use App\Models\CommunicationAccount;
use App\Services\Communication\CommunicationProviderRegistry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveCommunicationAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $settings = (array) $this->input('settings', []);
        $credentials = (array) $this->input('credentials', []);

        if (array_key_exists('api_version', $settings)) {
            $apiVersion = trim((string) $settings['api_version']);

            if ($apiVersion === '') {
                unset($settings['api_version']);
            } else {
                $settings['api_version'] = $apiVersion;
            }
        }

        // Pasted keys often carry stray spaces; a mail password may legitimately contain them.
        foreach ($credentials as $key => $value) {
            if (is_string($value) && $key !== 'password') {
                $credentials[$key] = trim($value);
            }
        }

        $this->merge([
            'settings' => $settings,
            'credentials' => $credentials,
        ]);
    }

    public function rules(): array
    {
        return [
            'label' => ['required', 'string', 'max:120'],
            'channel' => ['required', Rule::in(['email', 'sms', 'whatsapp'])],
            'provider' => ['required', 'string', 'max:60'],
            'is_active' => ['required', 'boolean'],
            'priority' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'hourly_limit' => ['nullable', 'integer', 'min:1'],
            'daily_limit' => ['nullable', 'integer', 'min:1'],
            'settings' => ['nullable', 'array'],
            'settings.host' => ['nullable', 'string', 'max:190'],
            'settings.port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'settings.username' => ['nullable', 'string', 'max:190'],
            'settings.encryption' => ['nullable', Rule::in(['tls', 'ssl', 'none'])],
            'settings.timeout' => ['nullable', 'integer', 'min:1', 'max:120'],
            'settings.from_name' => ['nullable', 'string', 'max:190'],
            'settings.from_address' => ['nullable', 'email', 'max:190'],
            'settings.reply_to' => ['nullable', 'email', 'max:190'],
            'settings.sender_id' => ['nullable', 'string', 'max:80'],
            'settings.from_number' => ['nullable', 'string', 'max:80'],
            'settings.account_sid' => ['nullable', 'string', 'max:190'],
            'settings.api_key' => ['nullable', 'string', 'max:1000'],
            'settings.phone_number_id' => ['nullable', 'string', 'max:190'],
            'settings.business_account_id' => ['nullable', 'string', 'max:190'],
            'settings.app_id' => ['nullable', 'string', 'max:190'],
            'settings.api_version' => ['nullable', 'string', 'max:20', 'regex:/^v[0-9]+\.[0-9]+$/'],
            'settings.display_phone_number' => ['nullable', 'string', 'max:80'],
            'credentials' => ['nullable', 'array'],
            'credentials.password' => ['nullable', 'string', 'max:2000'],
            'credentials.auth_token' => ['nullable', 'string', 'max:2000'],
            'credentials.api_secret' => ['nullable', 'string', 'max:2000'],
            'credentials.access_token' => ['nullable', 'string', 'max:4000'],
            'credentials.app_secret' => ['nullable', 'string', 'max:4000'],
            ...$this->providerFieldRules(),
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $channel = (string) $this->input('channel');
            $provider = (string) $this->input('provider');
            $registry = app(CommunicationProviderRegistry::class);
            $supported = $registry->supports($channel)
                ? $registry->has($channel, $provider)
                : $channel === 'whatsapp' && $provider === 'meta_cloud';

            if (! $supported) {
                $validator->errors()->add('provider', 'The selected provider is not supported for this channel.');

                return;
            }

            $account = $this->route('communicationAccount');
            $isCreating = $account === null;
            $required = match ($channel) {
                'email', 'sms' => $this->requiredProviderFields($registry->fields($channel, $provider), $account),
                'whatsapp' => ['settings.phone_number_id', 'settings.business_account_id', ...($isCreating ? ['credentials.access_token', 'credentials.app_secret'] : [])],
                default => [],
            };

            foreach ($required as $field) {
                if (! filled($this->input($field))) {
                    $validator->errors()->add($field, str($field)->afterLast('.')->headline().' is required.');
                }
            }

            if ($channel !== 'whatsapp') {
                return;
            }

            $accessToken = (string) $this->input('credentials.access_token', '');
            if ($accessToken !== ''
                && (! str_starts_with($accessToken, 'EAA') || strlen($accessToken) < 50)) {
                $validator->errors()->add(
                    'credentials.access_token',
                    'Enter a Meta access token. It should start with EAA; do not enter your Facebook password.'
                );
            }

            $appSecret = (string) $this->input('credentials.app_secret', '');
            if ($appSecret !== '' && preg_match('/^[a-f0-9]{32}$/i', $appSecret) !== 1) {
                $validator->errors()->add(
                    'credentials.app_secret',
                    'Enter the 32-character Meta App Secret; do not enter your Facebook password or Client Token.'
                );
            }
        }];
    }

    /** Rules for the selected provider's own fields. */
    private function providerFieldRules(): array
    {
        $fields = app(CommunicationProviderRegistry::class)->fields((string) $this->input('channel'), (string) $this->input('provider'));

        return collect($fields)->mapWithKeys(function (array $field): array {
            $rules = match ($field['type']) {
                'number' => ['integer', 'min:1', 'max:65535'],
                'email' => ['email', 'max:190'],
                'select' => [Rule::in(array_column($field['options'], 'value'))],
                'textarea', 'password' => ['string', 'max:4000'],
                default => ['string', 'max:500'],
            };
            $path = ($field['secret'] ? 'credentials.' : 'settings.').$field['key'];

            return [$path => ['nullable', ...$rules, ...($field['rules'] ?? [])]];
        })->all();
    }

    /**
     * Required fields of the provider. A secret may be left blank on edit when the account
     * already holds it for the same provider.
     */
    private function requiredProviderFields(array $fields, ?CommunicationAccount $account): array
    {
        $keepsSecrets = $account && $account->provider === $this->input('provider');

        return collect($fields)
            ->filter(fn (array $field): bool => $field['required'])
            ->reject(fn (array $field): bool => $field['secret'] && $keepsSecrets && filled($account->encrypted_credentials[$field['key']] ?? null))
            ->map(fn (array $field): string => ($field['secret'] ? 'credentials.' : 'settings.').$field['key'])
            ->values()
            ->all();
    }
}
