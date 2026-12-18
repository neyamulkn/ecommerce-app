<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class MarkManualAttendanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'employee_id' => ['required', 'integer', Rule::exists('hrm_employees', 'id')],
            'date' => ['required', 'date'],
            'status' => ['required', Rule::in(['present', 'absent', 'late', 'half_day', 'wfh', 'leave', 'holiday'])],
            'check_in' => ['nullable', 'required_with:check_out', 'date'],
            'check_out' => ['nullable', 'date', 'after_or_equal:check_in'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
