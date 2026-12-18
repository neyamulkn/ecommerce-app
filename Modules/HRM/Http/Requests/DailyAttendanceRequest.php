<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class DailyAttendanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'date' => 'nullable|date',
            'department_id' => 'nullable|exists:hrm_departments,id',
            'branch_id' => 'nullable|exists:hrm_branches,id',
            'shift_id' => 'nullable|exists:hrm_shifts,id',
            'search' => 'nullable|string|max:190',
            'status' => ['nullable', Rule::in(['present', 'absent', 'late', 'half_day', 'wfh', 'leave', 'holiday', 'week_off', 'not_marked'])],
        ];
    }
}
