<?php

namespace App\Http\Requests\CustomerPortal;

use App\Services\CustomerPortal\CustomerPhoneNumberService;
use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

class RegisterCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return app(CustomerPortalSettingsService::class)->registrationEnabled();
    }

    public function rules(): array
    {
        $settings = app(CustomerPortalSettingsService::class);
        $emailMode = $settings->registrationFieldMode('email');
        $phoneMode = $settings->registrationFieldMode('phone');
        $passwordEnabled = $settings->passwordLoginEnabled();

        return [
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['nullable', 'string', 'max:100'],
            'email' => [
                Rule::requiredIf($emailMode === 'required'),
                $emailMode === 'disabled' ? 'prohibited' : 'nullable',
                'email',
                'max:255',
                Rule::unique('users', 'email'),
                Rule::unique('customers', 'email')->whereNull('deleted_at'),
            ],
            'phone' => [
                Rule::requiredIf($phoneMode === 'required'),
                $phoneMode === 'disabled' ? 'prohibited' : 'nullable',
                'string',
                'regex:/^\+[1-9][0-9]{7,14}$/',
                Rule::unique('users', 'phone'),
            ],
            'password' => [
                Rule::requiredIf($passwordEnabled),
                'nullable',
                ...app(CustomerPortalSettingsService::class)->passwordValidationRules(),
                'confirmed',
            ],
            'terms' => ['accepted'],
        ];
    }

    public function after(): array
    {
        return [function ($validator): void {
            if (blank($this->input('email')) && blank($this->input('phone'))) {
                $validator->errors()->add('email', 'Enter an email address or phone number.');
            }
        }];
    }

    protected function prepareForValidation(): void
    {
        $firstName = trim((string) $this->input('first_name'));
        $lastName = trim((string) $this->input('last_name'));
        $email = strtolower(trim((string) $this->input('email')));
        $phone = app(CustomerPhoneNumberService::class)->normalize($this->input('phone'));

        $this->merge([
            'first_name' => $firstName,
            'last_name' => $lastName !== '' ? $lastName : null,
            'email' => $email !== '' ? $email : null,
            'phone' => $phone,
        ]);
    }

    protected function failedAuthorization(): void
    {
        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => 'Customer registration is currently disabled.',
            'errors' => [],
        ], 403));
    }
}
