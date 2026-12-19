<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class QuoteEcommerceShippingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'location_id' => ['nullable', 'integer'],
            // Without a product, the visitor's cart is quoted.
            'product_id' => ['nullable', 'integer'],
            'variant_id' => ['nullable', 'integer'],
            'quantity' => ['required_with:product_id', 'integer', 'min:1', 'max:100000'],
            'configuration' => ['nullable', 'array'],
            'cart_item_ids' => ['nullable', 'array', 'max:500'],
            'cart_item_ids.*' => ['integer'],
        ];
    }
}
