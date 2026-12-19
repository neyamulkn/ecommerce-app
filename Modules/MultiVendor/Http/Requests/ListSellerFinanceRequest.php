<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListSellerFinanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['requested', 'approved', 'processing', 'paid', 'rejected', 'cancelled'])],
            'entry_type' => ['nullable', Rule::in(['sale_earning', 'shipping_earning', 'return_reversal', 'payout', 'adjustment'])],
            'seller_id' => ['nullable', 'integer', 'exists:sellers,id'],
            'scope' => ['nullable', Rule::in([
                'seller_category', 'seller', 'category', 'global_price_band', 'global_default',
            ])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'cursor' => ['nullable', 'string'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ];
    }
}
