<?php

namespace App\Http\Requests\Admin;

use App\Services\CustomerImportExportService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerImportPreviewRequest extends FormRequest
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
        $formats = array_values(config('import-export.supported_import_formats', ['xlsx', 'xls', 'csv']));
        $maxUploadKilobytes = max(1, (int) config('import-export.max_upload_size_mb', 10)) * 1024;

        return [
            'file' => [
                'required',
                'file',
                'extensions:'.implode(',', $formats),
                'mimes:'.implode(',', $formats),
                'max:'.$maxUploadKilobytes,
            ],
            'mapping_json' => ['sometimes', 'json'],
            'mapping' => ['sometimes', 'array'],
            'mapping.*' => ['nullable', Rule::in([...array_keys(CustomerImportExportService::IMPORT_FIELDS), '__ignore__'])],
        ];
    }

    public function messages(): array
    {
        return [
            'file.extensions' => 'Please upload an XLSX, XLS, or CSV file.',
            'file.mimes' => 'Please upload an XLSX, XLS, or CSV file.',
            'file.max' => 'The import file may not be larger than '.max(1, (int) config('import-export.max_upload_size_mb', 10)).' MB.',
        ];
    }
}
