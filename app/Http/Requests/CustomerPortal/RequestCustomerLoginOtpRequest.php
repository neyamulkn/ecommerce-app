<?php

namespace App\Http\Requests\CustomerPortal;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RequestCustomerLoginOtpRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'identifier' => ['required', 'string', 'max:255'],
            'delivery_channel' => ['nullable', Rule::in(['email', 'sms', 'whatsapp'])],
        ];
    }

    protected function prepareForValidation(): void
    {
        $identifier = trim((string) $this->input('identifier'));

        $this->merge(['identifier' => filter_var($identifier, FILTER_VALIDATE_EMAIL)
            ? strtolower($identifier)
            : preg_replace('/[^0-9+]/', '', $identifier)]);
    }
}
