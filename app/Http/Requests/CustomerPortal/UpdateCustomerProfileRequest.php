<?php

namespace App\Http\Requests\CustomerPortal;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCustomerProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->user_type === 'customer';
    }

    public function rules(): array
    {
        return [
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['nullable', 'string', 'max:100'],
            'email' => ['prohibited'],
            'phone' => ['prohibited'],
            'present_address' => ['nullable', 'string', 'max:1000'],
            'present_city' => ['nullable', 'string', 'max:100'],
            'present_state' => ['nullable', 'string', 'max:100'],
            'present_postal_code' => ['nullable', 'string', 'max:30'],
            'present_country' => ['nullable', 'string', 'max:100'],
            'timezone' => ['nullable', 'timezone:all'],
        ];
    }
}
