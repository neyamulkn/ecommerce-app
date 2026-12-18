<?php

namespace App\Http\Requests\CustomerPortal;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RequestCustomerContactChangeRequest extends FormRequest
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
            'delivery_channel' => ['nullable', Rule::in(['email', 'sms', 'whatsapp'])],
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
        ]);
    }
}
