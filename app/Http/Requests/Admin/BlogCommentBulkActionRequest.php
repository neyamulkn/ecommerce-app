<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BlogCommentBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['moderate', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:blog_comments,id'],
            'values' => ['sometimes', 'array'],
            'values.status' => [
                Rule::requiredIf($this->input('action') === 'moderate'),
                'nullable',
                Rule::in(['approved', 'rejected', 'spam']),
            ],
        ];
    }
}
