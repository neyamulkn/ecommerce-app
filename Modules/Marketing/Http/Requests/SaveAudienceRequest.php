<?php

namespace Modules\Marketing\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveAudienceRequest extends FormRequest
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
            'is_active' => ['sometimes', 'boolean'],
            'filters' => ['nullable', 'array'],
            'filters.status' => ['nullable', 'string', 'max:50'],
            'filters.customer_type' => ['nullable', 'string', 'max:50'],
            'filters.country' => ['nullable', 'string', 'max:100'],
            'filters.state' => ['nullable', 'string', 'max:100'],
            'filters.city' => ['nullable', 'string', 'max:100'],
            'filters.tag' => ['nullable', 'string', 'max:100'],
            'filters.inactive_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'filters.min_lifetime_value' => ['nullable', 'numeric', 'min:0'],
            'filters.has_email' => ['nullable', 'boolean'],
            'filters.has_phone' => ['nullable', 'boolean'],
            'filters.has_whatsapp' => ['nullable', 'boolean'],
            'filters.last_order_from' => ['nullable', 'date'],
            'filters.last_order_to' => ['nullable', 'date', 'after_or_equal:filters.last_order_from'],
            'filters.min_order_count' => ['nullable', 'integer', 'min:0'],
            'filters.max_order_count' => ['nullable', 'integer', 'min:0', 'gte:filters.min_order_count'],
            'filters.include_recipient_ids' => ['nullable', 'array', 'max:1000'],
            'filters.include_recipient_ids.*' => ['integer', 'distinct', 'min:1'],
            'filters.exclude_recipient_ids' => ['nullable', 'array', 'max:1000'],
            'filters.exclude_recipient_ids.*' => ['integer', 'distinct', 'min:1'],
            'filters.subscribed_from' => ['nullable', 'date'],
            'filters.subscribed_to' => ['nullable', 'date', 'after_or_equal:filters.subscribed_from'],
            'filters.source' => ['nullable', 'in:customers,crm,newsletter'],
            'filters.crm_status' => ['nullable', 'string', 'max:50'],
            'filters.crm_source' => ['nullable', 'string', 'max:100'],
            'filters.crm_priority' => ['nullable', 'string', 'max:50'],
            'filters.crm_min_lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
        ];
    }
}
