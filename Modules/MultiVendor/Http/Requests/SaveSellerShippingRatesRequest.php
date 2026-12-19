<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveSellerShippingRatesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $required = 'required_if:rates.*.use_store_rate,false';

        return [
            'rates' => ['required', 'array', 'max:200'],
            'rates.*.zone_id' => ['required', 'integer', 'distinct', 'exists:ecommerce_shipping_zones,id'],
            'rates.*.use_store_rate' => ['required', 'boolean'],
            'rates.*.base_charge' => [$required, 'nullable', 'numeric', 'min:0', 'max:99999999'],
            'rates.*.included_weight' => [$required, 'nullable', 'numeric', 'min:0', 'max:9999'],
            'rates.*.extra_charge' => [$required, 'nullable', 'numeric', 'min:0', 'max:99999999'],
            'rates.*.free_over' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
            'rates.*.min_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'rates.*.max_days' => ['nullable', 'integer', 'min:0', 'max:365'],
        ];
    }

    public function messages(): array
    {
        return ['required_if' => 'Fill in the charge, included weight and extra charge of every rate you set yourself.'];
    }
}
