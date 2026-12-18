<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveB2BCustomerGroupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $group = $this->route('group');
        $groupId = $group instanceof B2BCustomerGroup ? $group->id : $group;

        return [
            'name' => ['required', 'string', 'max:190', Rule::unique('b2b_customer_groups', 'name')->ignore($groupId)->whereNull('deleted_at')],
            'description' => ['nullable', 'string', 'max:2000'],
            'assignment_method' => ['required', Rule::in(['manual', 'automatic'])],
            'filters' => ['nullable', 'array'],
            'filters.customer_type' => ['nullable', Rule::in(['individual', 'company'])],
            'filters.country' => ['nullable', 'string', 'max:100'],
            'filters.state' => ['nullable', 'string', 'max:100'],
            'filters.city' => ['nullable', 'string', 'max:100'],
            'filters.tag' => ['nullable', 'string', 'max:100'],
            'filters.exclude_customer_ids' => ['nullable', 'array', 'max:1000'],
            'filters.exclude_customer_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'status' => ['required', Rule::in(['active', 'inactive'])],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:65535'],
            'customer_ids' => [Rule::requiredIf(fn (): bool => $this->input('assignment_method', 'manual') === 'manual'), 'array'],
            'customer_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
        ];
    }
}
