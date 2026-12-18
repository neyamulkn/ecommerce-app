<?php

namespace App\Http\Requests\CustomerPortal;

use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Http\FormRequest;

class UpdateCustomerPasswordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->user_type === 'customer'
            && app(CustomerPortalSettingsService::class)->passwordLoginEnabled();
    }

    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string'],
            'password' => [
                'required',
                ...app(CustomerPortalSettingsService::class)->passwordValidationRules(),
                'confirmed',
            ],
        ];
    }
}
