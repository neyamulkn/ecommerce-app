<?php

namespace Modules\TaskManagement\Http\Requests;

use App\Services\Modules\ModuleOptionService;
use App\Services\SettingOptionService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TaskManagementTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:2000'],
            'related_entity' => ['nullable', 'string', 'max:80'],
            'related_type' => ['nullable', 'string', 'max:190'],
            'related_id' => ['nullable', 'integer'],
            'priority' => ['nullable', Rule::in($this->allowedPriorities())],
            'status' => [
                'nullable',
                'string',
                'max:50',
                Rule::exists('setting_options', 'key')
                    ->where('module', 'task_management')
                    ->where('group', 'task_statuses')
                    ->where('is_active', true),
            ],
            'start_at' => ['nullable', 'date'],
            'deadline_at' => ['nullable', 'date', Rule::when($this->filled('start_at'), ['after_or_equal:start_at'])],
            'completed_at' => ['nullable', 'date'],
            'remind_at' => ['nullable', 'date'],
            'assigned_to' => ['nullable', 'integer', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'assignee_ids' => ['nullable', 'array', 'max:50'],
            'assignee_ids.*' => ['integer', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'checklist' => ['nullable', 'array', 'max:100'],
            'checklist.*.id' => ['nullable'],
            'checklist.*.title' => ['required_with:checklist', 'string', 'max:190'],
            'checklist.*.completed' => ['nullable', 'boolean'],
            'checklist.*.is_completed' => ['nullable', 'boolean'],
            'tag_ids' => ['nullable', 'array', 'max:30'],
            'tag_ids.*' => [
                'integer',
                Rule::exists('setting_options', 'id')
                    ->where('module', 'task_management')
                    ->where('group', 'tags')
                    ->where('is_active', true),
            ],
            'tags' => ['nullable', 'array', 'max:30'],
            'tags.*.id' => [
                'nullable',
                'integer',
                Rule::exists('setting_options', 'id')
                    ->where('module', 'task_management')
                    ->where('group', 'tags')
                    ->where('is_active', true),
            ],
            'tags.*.name' => ['nullable', 'string', 'max:80'],
            'tags.*.color' => ['nullable', 'string', 'max:20'],
            'attachments' => ['nullable', 'array', 'max:50'],
            'attachments.*.media_id' => ['required', 'integer', 'exists:media,id'],
            'metadata' => ['nullable', 'array'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $relatedEntity = (string) $this->input('related_entity', '');

        if ($relatedEntity === '') {
            return;
        }

        $relatedType = app(ModuleOptionService::class)->relatedRecordMorphType($relatedEntity);

        if (! is_string($relatedType)) {
            return;
        }

        $this->merge([
            'related_type' => $relatedType,
        ]);
    }

    private function allowedPriorities(): array
    {
        return app(SettingOptionService::class)
            ->group('task_management', 'priorities', activeOnly: true)
            ->pluck('key')
            ->all();
    }
}
