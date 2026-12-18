<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TranslationImportRequest extends FormRequest
{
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
            'duplicate_strategy' => ['sometimes', Rule::in(['skip', 'update', 'fill_empty'])],
        ];
    }

    public function messages(): array
    {
        $size = max(1, (int) config('import-export.max_upload_size_mb', 10));

        return [
            'file.extensions' => 'Please upload an XLSX, XLS, or CSV file.',
            'file.mimes' => 'Please upload an XLSX, XLS, or CSV file.',
            'file.max' => 'The import file may not be larger than '.$size.' MB.',
        ];
    }
}
