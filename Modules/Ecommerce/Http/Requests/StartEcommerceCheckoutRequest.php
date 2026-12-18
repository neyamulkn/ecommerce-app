<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StartEcommerceCheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'source' => ['required', Rule::in(['cart', 'buy_now'])],
            'cart_item_ids' => ['required_if:source,cart', 'array', 'min:1'],
            'cart_item_ids.*' => ['integer'],
            'product_id' => ['required_if:source,buy_now', 'integer', 'exists:ecommerce_products,id'],
            'variant_id' => ['nullable', 'integer', 'exists:ecommerce_product_variants,id'],
            'quantity' => ['required_if:source,buy_now', 'integer', 'min:1', 'max:100000'],
            'configuration' => ['nullable', 'array', 'max:20'],
        ];
    }
}
