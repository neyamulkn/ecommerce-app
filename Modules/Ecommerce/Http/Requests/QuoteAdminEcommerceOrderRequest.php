<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Models\EcommerceOrder;

class QuoteAdminEcommerceOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'customer_mode' => ['required', Rule::in(['existing', 'walk_in'])],
            'customer_id' => ['nullable', 'required_if:customer_mode,existing', 'integer', 'exists:customers,id'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.product_id' => ['required', 'integer', 'exists:ecommerce_products,id'],
            'items.*.variant_id' => ['nullable', 'integer', 'exists:ecommerce_product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'discount_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'discount_value' => ['required', 'numeric', 'min:0', 'max:999999999999.99'],
            'shipping_address' => ['nullable', 'array'],
            'shipping_address.city' => ['nullable', 'string', 'max:100'],
            'shipping_address.state' => ['nullable', 'string', 'max:100'],
            'shipping_address.country' => ['nullable', 'string', 'max:100'],
            'shipping_total' => ['required', 'numeric', 'min:0', 'max:999999999999.99'],
            'tax_total' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'payment_mode' => ['sometimes', Rule::in(EcommerceOrder::PAYMENT_MODES)],
            'payment_fee' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'received_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
        ];
    }
}
