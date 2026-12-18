<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AddEcommerceCartItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'product_id' => ['required', 'integer', 'exists:ecommerce_products,id'],
            'variant_id' => ['nullable', 'integer', 'exists:ecommerce_product_variants,id'],
            'quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'configuration' => ['nullable', 'array', 'max:20'],
        ];
    }
}
