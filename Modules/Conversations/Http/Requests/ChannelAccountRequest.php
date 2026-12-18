<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Modules\Conversations\Enums\Channel;

class ChannelAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'access_token' => trim((string) $this->input('access_token', '')),
            'app_secret' => trim((string) $this->input('app_secret', '')),
            'api_version' => filled($this->input('api_version'))
                ? trim((string) $this->input('api_version'))
                : null,
        ]);
    }

    public function rules(): array
    {
        $accountId = $this->route('account')?->id;
        $channel = (string) ($this->input('channel') ?? Channel::WhatsApp->value);
        $isWhatsApp = $channel === Channel::WhatsApp->value;

        return [
            'label' => ['required', 'string', 'max:150'],
            'channel' => ['required', Rule::in(Channel::values())],
            'external_id' => [
                'required',
                'string',
                'max:190',
                Rule::unique('communication_accounts', 'external_id')
                    ->where(fn ($query) => $query->where('channel', $channel)->whereNull('deleted_at'))
                    ->ignore($accountId),
            ],
            'waba_id' => [$isWhatsApp ? 'required' : 'nullable', 'string', 'max:190', 'regex:/^[0-9]+$/'],
            'display_phone_number' => ['nullable', 'string', 'max:50'],
            'access_token' => [$this->isMethod('post') ? 'required' : 'nullable', 'string'],
            'app_id' => ['nullable', 'string', 'max:190'],
            'app_secret' => [$this->isMethod('post') ? 'required' : 'nullable', 'string'],
            'webhook_verify_token' => ['nullable', 'string', 'max:190'],
            'api_version' => ['nullable', 'string', 'max:20', 'regex:/^v[0-9]+\.[0-9]+$/'],
            'is_default' => ['sometimes', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $accessToken = (string) $this->input('access_token', '');
            if ($accessToken !== ''
                && (! str_starts_with($accessToken, 'EAA') || strlen($accessToken) < 50)) {
                $validator->errors()->add(
                    'access_token',
                    'Enter a Meta access token. It should start with EAA; do not enter your Facebook password.'
                );
            }

            $appSecret = (string) $this->input('app_secret', '');
            if ($appSecret !== '' && preg_match('/^[a-f0-9]{32}$/i', $appSecret) !== 1) {
                $validator->errors()->add(
                    'app_secret',
                    'Enter the 32-character Meta App Secret; do not enter your Facebook password or Client Token.'
                );
            }
        }];
    }
}
