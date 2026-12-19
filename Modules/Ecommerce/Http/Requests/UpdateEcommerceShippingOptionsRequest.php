<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEcommerceShippingOptionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'fixed_charge_per' => ['required', Rule::in(['product', 'unit'])],
            'volumetric_divisor' => ['required', 'integer', 'min:0', 'max:100000'],
            'class_charges' => ['required', 'array:Bulky,Fragile,Battery / restricted'],
            'class_charges.*' => ['required', 'numeric', 'min:0', 'max:99999999'],
            'free_shipping_minimum' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
        ];
    }
}
