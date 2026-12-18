<?php

namespace App\Http\Requests\Admin;

use App\Services\CustomerImportExportService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerExportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'scope' => ['required', Rule::in(['all', 'filtered', 'selected'])],
            'format' => ['required', Rule::in(['xlsx', 'csv'])],
            'columns' => ['required', 'array', 'min:1', 'max:40'],
            'columns.*' => ['required', 'distinct', Rule::in(array_keys(CustomerImportExportService::EXPORT_FIELDS))],
            'ids' => ['required_if:scope,selected', 'array', 'max:500'],
            'ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'search' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', Rule::in(['active', 'pending', 'inactive', 'blocked'])],
            'customer_type' => ['nullable', Rule::in(['individual', 'company'])],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high'])],
            'order_activity' => ['nullable', Rule::in(['with', 'without'])],
            'quick_view' => ['nullable', Rule::in(['new_this_month', 'inactive', 'with_orders'])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
        ];
    }
}
