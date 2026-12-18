<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\File;

class StoreInboxMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('body')) {
            $this->merge(['body' => trim((string) $this->input('body'))]);
        }
    }

    public function rules(): array
    {
        return [
            'source_id' => ['required', 'integer', 'min:1'],
            'body' => ['nullable', 'string', 'required_without:attachments', 'min:2', 'max:10000'],
            'attachments' => ['sometimes', 'array', 'max:'.config('inbox.attachments.max_files', 5)],
            'attachments.*' => [
                'file',
                File::types(config('inbox.attachments.allowed_extensions', []))
                    ->min(1)
                    ->max(config('inbox.attachments.max_file_mb', 5) * 1024),
            ],
            'visibility' => ['nullable', Rule::in(['public', 'internal'])],
            'reply_to_id' => ['nullable', 'integer', 'exists:inbox_messages,id'],
        ];
    }
}
