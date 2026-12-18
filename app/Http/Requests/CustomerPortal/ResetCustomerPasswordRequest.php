<?php

namespace App\Http\Requests\CustomerPortal;

use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Http\FormRequest;

class ResetCustomerPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'email', 'max:255'],
            'token' => ['required', 'string'],
            'password' => [
                'required',
                ...app(CustomerPortalSettingsService::class)->passwordValidationRules(),
                'confirmed',
            ],
        ];
    }
}
