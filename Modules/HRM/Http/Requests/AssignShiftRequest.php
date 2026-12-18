<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AssignShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'department_id' => ['nullable', 'required_without:employee_ids', 'exists:hrm_departments,id'],
            'employee_ids' => ['nullable', 'required_without:department_id', 'array', 'min:1'],
            'employee_ids.*' => ['integer', 'distinct', 'exists:hrm_employees,id'],
        ];
    }
}
