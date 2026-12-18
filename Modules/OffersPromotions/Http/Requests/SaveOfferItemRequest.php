<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveOfferItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'product_id' => ['required', 'integer', Rule::exists('ecommerce_products', 'id')->whereNull('deleted_at')],
            'variant_id' => ['nullable', 'integer', 'exists:ecommerce_product_variants,id'],
            'offer_price' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'discount_percentage' => ['nullable', 'numeric', 'gt:0', 'lt:100'],
            'offer_quantity' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'per_customer_limit' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
        ];
    }
}
