<?php

namespace Modules\TaskManagement\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TaskManagementTaskReorderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'tasks' => ['required', 'array', 'min:1', 'max:500'],
            'tasks.*.id' => ['required', 'integer', 'distinct', 'exists:task_management_tasks,id'],
            'tasks.*.status' => [
                'required',
                'string',
                'max:50',
                Rule::exists('setting_options', 'key')
                    ->where('module', 'task_management')
                    ->where('group', 'task_statuses')
                    ->where('is_active', true),
            ],
            'tasks.*.sort_order' => ['required', 'integer', 'min:0', 'max:10000'],
        ];
    }
}
