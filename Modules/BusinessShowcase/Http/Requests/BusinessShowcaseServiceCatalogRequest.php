<?php

namespace Modules\BusinessShowcase\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BusinessShowcaseServiceCatalogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:150'],
            'featured' => ['nullable', 'boolean'],
            'ids' => ['nullable', 'array', 'max:18'],
            'ids.*' => ['integer', 'distinct', 'min:1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:24'],
        ];
    }
}
