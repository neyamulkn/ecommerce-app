<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveCustomerAudienceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:1000'],
            'type' => ['required', Rule::in(['dynamic', 'static'])],
            'is_active' => ['sometimes', 'boolean'],
            'filters' => ['nullable', 'array'],
            'filters.status' => ['nullable', 'string', 'max:50'],
            'filters.customer_type' => ['nullable', 'string', 'max:50'],
            'filters.customer_group' => ['nullable', 'string', 'max:100'],
            'filters.country' => ['nullable', 'string', 'max:100'],
            'filters.state' => ['nullable', 'string', 'max:100'],
            'filters.city' => ['nullable', 'string', 'max:100'],
            'filters.tag' => ['nullable', 'string', 'max:100'],
            'filters.has_email' => ['nullable', 'boolean'],
            'filters.has_phone' => ['nullable', 'boolean'],
            'filters.has_whatsapp' => ['nullable', 'boolean'],
            'filters.created_from' => ['nullable', 'date'],
            'filters.created_to' => ['nullable', 'date', 'after_or_equal:filters.created_from'],
            'filters.inactive_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'filters.min_lifetime_value' => ['nullable', 'numeric', 'min:0'],
            'filters.last_order_from' => ['nullable', 'date'],
            'filters.last_order_to' => ['nullable', 'date', 'after_or_equal:filters.last_order_from'],
            'filters.min_order_count' => ['nullable', 'integer', 'min:0'],
            'filters.max_order_count' => ['nullable', 'integer', 'min:0', 'gte:filters.min_order_count'],
            'filters.last_order_from' => ['nullable', 'date'],
            'filters.last_order_to' => ['nullable', 'date', 'after_or_equal:filters.last_order_from'],
            'filters.no_order_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'filters.min_order_count' => ['nullable', 'integer', 'min:0'],
            'filters.max_order_count' => ['nullable', 'integer', 'min:0', 'gte:filters.min_order_count'],
            'filters.min_order_spend' => ['nullable', 'numeric', 'min:0'],
            'filters.max_order_spend' => ['nullable', 'numeric', 'min:0', 'gte:filters.min_order_spend'],
            'filters.include_customer_ids' => ['nullable', 'array', 'max:1000'],
            'filters.include_customer_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'filters.exclude_customer_ids' => ['nullable', 'array', 'max:1000'],
            'filters.exclude_customer_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'filters.include_recipient_ids' => ['nullable', 'array', 'max:1000'],
            'filters.include_recipient_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'filters.exclude_recipient_ids' => ['nullable', 'array', 'max:1000'],
            'filters.exclude_recipient_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'filters.source' => ['nullable', 'in:customers'],
            'member_ids' => ['nullable', 'required_if:type,static', 'array', 'min:1', 'max:5000'],
            'member_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'type' => $this->input('type', 'dynamic'),
        ]);
    }
}
