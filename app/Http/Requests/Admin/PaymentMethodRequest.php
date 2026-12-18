<?php

namespace App\Http\Requests\Admin;

use App\Models\PaymentMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PaymentMethodRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $paymentMethod = $this->route('paymentMethod');
        $isSystemUpdate = $paymentMethod?->is_system === true;

        return [
            'name' => [
                Rule::requiredIf(! $isSystemUpdate),
                'string',
                'max:190',
                Rule::unique('payment_methods', 'name')
                    ->ignore($paymentMethod?->id)
                    ->whereNull('deleted_at'),
            ],
            'logo' => ['nullable', 'string', 'max:2048'],
            'direction' => [Rule::requiredIf(! $isSystemUpdate), Rule::in(PaymentMethod::DIRECTIONS)],
            'is_active' => ['sometimes', 'boolean'],
            'is_checkout_enabled' => ['sometimes', 'boolean'],
            'checkout_instructions' => ['nullable', 'string', 'max:2000'],
            'requires_checkout_reference' => ['sometimes', 'boolean'],
            'allows_checkout_proof' => ['sometimes', 'boolean'],
        ];
    }
}
