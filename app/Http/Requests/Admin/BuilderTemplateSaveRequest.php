<?php

namespace App\Http\Requests\Admin;

class BuilderTemplateSaveRequest extends BuilderTemplateLocaleRequest
{
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'sync_mode' => ['nullable', 'in:structure_only,none'],
            'sections' => ['required', 'array', 'max:250'],
            'sections.*' => ['array'],
        ];
    }
}
