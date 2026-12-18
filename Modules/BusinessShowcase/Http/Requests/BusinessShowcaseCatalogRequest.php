<?php

namespace Modules\BusinessShowcase\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BusinessShowcaseCatalogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:150'],
            'category' => ['nullable', 'string', 'max:200'],
            'brand' => ['nullable', 'string', 'max:200'],
            'featured' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:48'],
        ];
    }
}
