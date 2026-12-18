<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CrmStaffPerformanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:255'],
            'date_range' => ['nullable', Rule::in(['today', 'last_7_days', 'last_30_days', 'last_90_days', 'this_month', 'custom'])],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
            'sort_by' => ['nullable', Rule::in([
                'name',
                'leads_handled',
                'open_leads',
                'conversion_count',
                'lost_count',
                'conversion_rate',
                'completed_follow_ups',
                'overdue_follow_ups',
                'avg_conversion_days',
                'won_value',
            ])],
            'sort_direction' => ['nullable', Rule::in(['asc', 'desc'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', Rule::in([10, 20, 50, 100])],
        ];
    }
}
