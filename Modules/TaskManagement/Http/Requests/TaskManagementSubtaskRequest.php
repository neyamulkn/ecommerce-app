<?php

namespace Modules\TaskManagement\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TaskManagementSubtaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post') && strtolower((string) $this->input('_method')) !== 'put';

        return [
            'title' => [$creating ? 'required' : 'sometimes', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:2000'],
            'assigned_to' => ['nullable', 'integer', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'deadline_at' => ['nullable', 'date'],
            'status' => [
                'nullable',
                'string',
                'max:50',
                Rule::exists('setting_options', 'key')
                    ->where('module', 'task_management')
                    ->where('group', 'task_statuses')
                    ->where('is_active', true),
            ],
        ];
    }
}
