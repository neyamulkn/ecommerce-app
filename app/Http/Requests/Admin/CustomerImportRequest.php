<?php

namespace App\Http\Requests\Admin;

use Illuminate\Validation\Rule;

class CustomerImportRequest extends CustomerImportPreviewRequest
{
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'duplicate_strategy' => ['required', Rule::in(['skip', 'update', 'fill_empty'])],
            'confirm_update' => ['sometimes', 'boolean'],
        ];
    }
}
