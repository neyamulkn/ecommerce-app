<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class B2BPricingRuleIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
            'audience_type' => ['nullable', Rule::in(['all_b2b', 'customer_group'])],
            'customer_group_id' => ['nullable', 'integer', 'exists:b2b_customer_groups,id'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ];
    }
}
