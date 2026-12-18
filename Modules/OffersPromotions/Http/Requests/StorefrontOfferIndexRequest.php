<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\OffersPromotions\Services\OfferBenefitRegistry;

class StorefrontOfferIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'benefit_type' => ['nullable', Rule::in(app(OfferBenefitRegistry::class)->keys())],
            'sort' => ['nullable', Rule::in(['priority', 'ending', 'latest'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:24'],
        ];
    }
}
