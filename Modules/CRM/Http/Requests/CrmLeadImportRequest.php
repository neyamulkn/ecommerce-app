<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\CRM\Services\CrmLeadImportExportService;

class CrmLeadImportRequest extends FormRequest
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
        $maxKilobytes = max(1, (int) config('import-export.max_upload_size_mb', 10)) * 1024;

        return [
            'file' => ['required', 'file', 'extensions:'.implode(',', $formats), 'mimes:'.implode(',', $formats), 'max:'.$maxKilobytes],
            'mapping_json' => ['sometimes', 'json'],
            'mapping' => ['sometimes', 'array'],
            'mapping.*' => ['nullable', Rule::in([...array_keys(CrmLeadImportExportService::IMPORT_FIELDS), '__ignore__'])],
            'duplicate_strategy' => ['required', Rule::in(['skip', 'update', 'fill_empty'])],
            'confirm_update' => ['sometimes', 'boolean'],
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
