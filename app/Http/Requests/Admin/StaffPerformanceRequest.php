<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StaffPerformanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:120'],
            'date_range' => ['nullable', Rule::in(['today', 'last_7_days', 'last_30_days', 'last_90_days', 'this_month', 'custom'])],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
            'sort_by' => ['nullable', Rule::in([
                'name',
                'customers',
                'orders',
                'order_value',
                'activity',
                'crm_converted',
                'tasks_completed',
                'tickets_resolved',
                'conversations_closed',
            ])],
            'sort_direction' => ['nullable', Rule::in(['asc', 'desc'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', Rule::in([10, 20, 50, 100])],
        ];
    }
}
