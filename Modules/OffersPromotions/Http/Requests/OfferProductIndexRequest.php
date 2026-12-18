<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Modules\Ecommerce\Http\Requests\StorefrontProductIndexRequest;

class OfferProductIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            ...StorefrontProductIndexRequest::filterRules(),
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:48'],
            'include_filters' => ['nullable', 'boolean'],
        ];
    }
}
