<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\HRM\Services\EmployeeCsvService;

class ImportEmployeesRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $mapping = json_decode((string) $this->input('mapping_json', '{}'), true);
        if (is_array($mapping)) {
            $this->merge(['mapping' => $mapping]);
        }
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'extensions:csv,txt,xlsx,xls', 'mimes:csv,txt,xlsx,xls', 'max:5120'],
            'duplicate_strategy' => ['required', Rule::in(['skip', 'update'])],
            'preview' => ['sometimes', 'boolean'],
            'mapping_json' => ['sometimes', 'json'],
            'mapping' => ['sometimes', 'array'],
            'mapping.*' => ['nullable', Rule::in([...array_keys(EmployeeCsvService::FIELDS), '__ignore__'])],
        ];
    }

    public function messages(): array
    {
        return [
            'file.mimes' => 'Please upload an Excel or CSV file.',
            'file.extensions' => 'Please upload an XLSX, XLS, or CSV file.',
            'file.max' => 'The file may not be larger than 5 MB.',
        ];
    }
}
