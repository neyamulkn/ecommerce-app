<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SellerCampaignProductOptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => [
                'nullable',
                'integer',
                Rule::exists('ecommerce_products', 'id')->whereNull('deleted_at'),
            ],
        ];
    }
}
