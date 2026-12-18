<?php

namespace App\Http\Requests\Admin;

use App\Services\CustomerImportExportService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerImportTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'columns' => ['sometimes', 'array', 'max:40'],
            'columns.*' => ['required', 'distinct', Rule::in(array_keys(CustomerImportExportService::IMPORT_FIELDS))],
        ];
    }
}
