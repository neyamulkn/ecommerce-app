<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLeaveTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:190', Rule::unique('hrm_leave_types', 'name')],
            'is_paid' => ['sometimes', 'boolean'],
            'annual_days' => ['required', 'numeric', 'min:0', 'max:365'],
            'carry_forward_max' => ['sometimes', 'numeric', 'min:0', 'max:365'],
        ];
    }
}
