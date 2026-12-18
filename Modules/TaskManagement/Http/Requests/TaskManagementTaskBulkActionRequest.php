<?php

namespace Modules\TaskManagement\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TaskManagementTaskBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['change_status', 'assign', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:task_management_tasks,id'],
            'values' => ['sometimes', 'array'],
            'values.status' => [
                Rule::requiredIf($this->input('action') === 'change_status'),
                'nullable',
                'string',
                Rule::exists('setting_options', 'key')
                    ->where('module', 'task_management')
                    ->where('group', 'task_statuses')
                    ->where('is_active', true),
            ],
            'values.assigned_to' => [
                Rule::requiredIf($this->input('action') === 'assign'),
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where('user_type', 'admin'),
            ],
        ];
    }
}
