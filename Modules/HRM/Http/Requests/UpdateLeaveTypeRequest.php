<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateLeaveTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:190', Rule::unique('hrm_leave_types', 'name')->ignore($this->route('leaveType'))],
            'is_paid' => ['sometimes', 'boolean'],
            'annual_days' => ['sometimes', 'required', 'numeric', 'min:0', 'max:365'],
            'carry_forward_max' => ['sometimes', 'numeric', 'min:0', 'max:365'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
