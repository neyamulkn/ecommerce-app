<?php

namespace App\Http\Requests\CustomerPortal;

use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Http\FormRequest;

class VerifyCustomerLoginOtpRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'identifier' => ['required', 'string', 'max:255'],
            'code' => [
                'required',
                'digits:'.app(CustomerPortalSettingsService::class)->otpCodeLength(),
            ],
        ];
    }

    protected function prepareForValidation(): void
    {
        $identifier = trim((string) $this->input('identifier'));

        $this->merge([
            'identifier' => filter_var($identifier, FILTER_VALIDATE_EMAIL)
                ? strtolower($identifier)
                : preg_replace('/[^0-9+]/', '', $identifier),
            'code' => preg_replace('/\D/', '', (string) $this->input('code')),
        ]);
    }
}
