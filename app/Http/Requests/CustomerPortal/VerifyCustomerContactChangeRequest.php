<?php

namespace App\Http\Requests\CustomerPortal;

use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class VerifyCustomerContactChangeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->user_type === 'customer';
    }

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(['email', 'phone'])],
            'purpose' => ['required', Rule::in(['change', 'verify'])],
            'value' => ['required', 'string', 'max:255'],
            'code' => [
                'required',
                'digits:'.app(CustomerPortalSettingsService::class)->otpCodeLength(),
            ],
        ];
    }

    protected function prepareForValidation(): void
    {
        $type = (string) $this->input('type');
        $value = trim((string) $this->input('value'));

        $this->merge([
            'purpose' => $this->input('purpose', 'change'),
            'value' => $type === 'email'
                ? strtolower($value)
                : preg_replace('/[^0-9+]/', '', $value),
            'code' => preg_replace('/\D/', '', (string) $this->input('code')),
        ]);
    }
}
