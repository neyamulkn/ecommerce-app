<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SavePageBuilderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'page_id' => ['nullable', 'integer', 'exists:pages,id'],
            'locale' => ['nullable', 'string', 'max:10'],
            'sync_mode' => ['nullable', 'in:structure_only,none'],
            'sections' => ['required', 'array', 'max:250'],
            'sections.*' => ['array'],
        ];
    }
}
