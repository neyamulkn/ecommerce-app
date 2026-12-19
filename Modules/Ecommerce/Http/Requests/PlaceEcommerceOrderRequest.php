<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Services\EcommerceSettingsService;

class PlaceEcommerceOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $methods = app(EcommerceSettingsService::class)->checkoutPaymentMethods();
        $selectedMethod = $methods->firstWhere('key', $this->input('payment_method'));
        $requiresReference = (bool) data_get(
            $selectedMethod?->configuration,
            'requires_checkout_reference',
            false,
        );
        $allowsProof = (bool) data_get(
            $selectedMethod?->configuration,
            'allows_checkout_proof',
            false,
        );

        return [
            'expected_grand_total' => ['required', 'numeric', 'min:0'],
            'contact.name' => ['required', 'string', 'max:150'],
            'contact.email' => ['nullable', 'email', 'max:190', 'required_without:contact.phone'],
            'contact.phone' => ['nullable', 'string', 'max:40', 'required_without:contact.email'],
            'shipping_address.location_id' => ['nullable', 'integer'],
            'shipping_address.address' => ['nullable', 'string', 'max:500'],
            'shipping_address.city' => ['nullable', 'string', 'max:100'],
            'shipping_address.state' => ['nullable', 'string', 'max:100'],
            'shipping_address.postal_code' => ['nullable', 'string', 'max:30'],
            'shipping_address.country' => ['nullable', 'string', 'max:100'],
            'billing_same_as_shipping' => ['nullable', 'boolean'],
            'billing_address' => ['nullable', 'array'],
            'apply_store_credit' => ['nullable', 'boolean'],
            'payment_method' => [
                'nullable',
                Rule::requiredIf(! $this->boolean('apply_store_credit')),
                Rule::in($methods->pluck('key')->all()),
                Rule::exists('payment_methods', 'key')->where(
                    fn ($query) => $query->where('is_active', true)
                        ->where('is_checkout_enabled', true)
                        ->whereIn('direction', ['receive', 'both']),
                ),
            ],
            'payment_reference' => [
                Rule::requiredIf($requiresReference),
                'nullable',
                'string',
                'max:190',
            ],
            'payment_note' => ['nullable', 'string', 'max:1000'],
            'payment_proof' => [
                Rule::prohibitedIf(! $allowsProof),
                'nullable',
                'file',
                'mimes:jpg,jpeg,png,webp,pdf',
                'max:5120',
            ],
            'customer_note' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
