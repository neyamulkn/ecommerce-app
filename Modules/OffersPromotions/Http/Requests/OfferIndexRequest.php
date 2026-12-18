<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class OfferIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'benefit_type' => ['nullable', Rule::in(array_keys(config('offers-promotions.benefit_types', [])))],
            'sale_mode' => ['nullable', Rule::in(collect(config('offers-promotions.sale_modes', []))->pluck('value')->all())],
            'status' => ['nullable', Rule::in(['draft', 'active', 'paused', 'scheduled', 'ended'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
