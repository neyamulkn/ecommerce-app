<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveOfferItemsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.product_id' => ['required', 'integer', 'min:1'],
            'items.*.variant_id' => ['nullable', 'integer', 'min:1'],
            'items.*.offer_price' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'items.*.discount_percentage' => ['nullable', 'numeric', 'gt:0', 'lt:100'],
            'items.*.offer_quantity' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'items.*.per_customer_limit' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
        ];
    }
}
