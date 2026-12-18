<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;
use Modules\MultiVendor\Services\SellerPortalSettings;

class RegisterSellerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return app(SellerPortalSettings::class)->all()['registration_enabled'];
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'shop_name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'terms' => ['accepted'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'shop_name' => trim((string) $this->input('shop_name')),
            'email' => strtolower(trim((string) $this->input('email'))),
        ]);
    }

    protected function failedAuthorization(): void
    {
        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => 'Seller registration is disabled.',
            'errors' => [],
        ], 403));
    }
}
