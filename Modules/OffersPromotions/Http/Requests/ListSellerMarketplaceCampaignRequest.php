<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ListSellerMarketplaceCampaignRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'cursor' => ['nullable', 'string', 'max:1000'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
        ];
    }
}
