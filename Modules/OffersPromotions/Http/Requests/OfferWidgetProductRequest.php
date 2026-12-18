<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class OfferWidgetProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'mode' => ['nullable', Rule::in(['eligible', 'selected', 'random', 'category_mix'])],
            'limit' => ['nullable', 'integer', 'min:1', 'max:24'],
            'product_ids' => ['nullable', 'array', 'max:24'],
            'product_ids.*' => ['integer', 'min:1', 'distinct'],
        ];
    }
}
