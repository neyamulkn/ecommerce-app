<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateB2BWholesaleSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array'],
            'settings.pricing' => ['required', 'array'],
            'settings.pricing.product_specific_enabled' => ['required', 'boolean'],
            'settings.pricing.bulk_rules_enabled' => ['required', 'boolean'],
            'settings.pricing.allow_public_pricing' => ['required', 'boolean'],
            'settings.pricing.allow_customer_specific_pricing' => ['required', 'boolean'],
            'settings.pricing.allow_purchase_restrictions' => ['required', 'boolean'],
            'settings.pricing.default_audience' => [
                'required',
                Rule::in(['approved_b2b', 'customer_group', 'everyone']),
            ],
            'settings.pricing.default_minimum_quantity' => ['required', 'integer', 'min:1', 'max:999999'],
            'settings.applications' => ['required', 'array'],
            'settings.applications.enabled' => ['required', 'boolean'],
            'settings.applications.require_documents' => ['required', 'boolean'],
            'settings.applications.allow_reapplication' => ['required', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $pricing = (array) $this->input('settings.pricing', []);

            if (($pricing['default_audience'] ?? null) === 'everyone'
                && ! ($pricing['allow_public_pricing'] ?? false)) {
                $validator->errors()->add(
                    'settings.pricing.default_audience',
                    'Enable public quantity pricing before using it as the default audience.',
                );
            }
        }];
    }
}
