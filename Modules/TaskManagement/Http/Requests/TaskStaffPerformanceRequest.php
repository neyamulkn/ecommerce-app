<?php

namespace Modules\TaskManagement\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TaskStaffPerformanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission('task-management-reports') === true
            || $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:190'],
            'date_range' => ['nullable', Rule::in(['today', 'last_7_days', 'last_30_days', 'last_90_days', 'this_month', 'custom'])],
            'from_date' => ['nullable', 'required_if:date_range,custom', 'date_format:Y-m-d'],
            'to_date' => ['nullable', 'required_if:date_range,custom', 'date_format:Y-m-d', 'after_or_equal:from_date'],
            'scope' => ['nullable', Rule::in(['all', 'open', 'completed', 'overdue', 'cancelled'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
