<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MonthlyAttendanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'month' => 'nullable|integer|min:1|max:12',
            'year' => 'nullable|integer|min:2000|max:2100',
            'employee_id' => 'nullable|exists:hrm_employees,id',
            'department_id' => 'nullable|exists:hrm_departments,id',
            'branch_id' => 'nullable|exists:hrm_branches,id',
        ];
    }
}
