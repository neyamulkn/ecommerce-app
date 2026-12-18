<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\HRM\Services\ReportService;

class RunReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(array_keys(ReportService::TYPES))],
            'date_from' => ['nullable', 'date'],
            'date_to' => [
                'nullable',
                'date',
                ...($this->filled('date_from') ? ['after_or_equal:date_from'] : []),
            ],
            'employee_id' => ['nullable', 'integer', Rule::exists('hrm_employees', 'id')],
            'department_id' => ['nullable', 'integer', Rule::exists('hrm_departments', 'id')],
            'designation_id' => ['nullable', 'integer', Rule::exists('hrm_designations', 'id')],
            'branch_id' => ['nullable', 'integer', Rule::exists('hrm_branches', 'id')],
            'status' => ['nullable', Rule::in(['active', 'probation', 'on_notice', 'resigned', 'terminated', 'inactive'])],
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'view_mode' => ['nullable', Rule::in(['summary', 'details'])],
            'pdf_format' => ['nullable', Rule::in(['summary', 'details'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
