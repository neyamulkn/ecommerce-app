<?php

namespace Modules\TaskManagement\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class TaskManagementTaskCommentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'body' => ['nullable', 'string', 'max:20000'],
            'parent_id' => ['nullable', 'integer', 'exists:task_management_comments,id'],
            'attachments' => ['nullable', 'array', 'max:20'],
            'attachments.*.media_id' => ['required', 'integer', 'exists:media,id'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $body = trim(strip_tags((string) $this->input('body', '')));
            $attachments = array_filter((array) $this->input('attachments', []), fn ($item): bool => filled($item['media_id'] ?? null));

            if ($body === '' && $attachments === []) {
                $validator->errors()->add('body', 'The comment body or at least one attachment is required.');
            }
        });
    }
}
