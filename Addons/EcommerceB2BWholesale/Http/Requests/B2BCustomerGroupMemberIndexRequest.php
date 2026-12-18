<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class B2BCustomerGroupMemberIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:190'],
            'status' => ['nullable', Rule::in(['active', 'inactive', 'blocked'])],
            'customer_type' => ['nullable', Rule::in(['individual', 'company'])],
            'country' => ['nullable', 'string', 'max:100'],
            'membership' => ['nullable', Rule::in(['all', 'selected', 'ungrouped', 'other'])],
            'group_id' => ['nullable', 'integer', 'exists:b2b_customer_groups,id'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
