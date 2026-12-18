<?php

namespace Addons\DocumentIntelligence\Http\Requests;

use Addons\DocumentIntelligence\Models\OcrSetting;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class ScanDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $documentTypes = array_keys(config('document-intelligence.document_types', []));
        $mimes = implode(',', config('document-intelligence.upload.mimes', ['jpg', 'jpeg', 'png', 'pdf']));
        $maxKb = (int) config('document-intelligence.upload.max_kb', 10240);

        return [
            'module_name' => ['required', 'string', 'max:50'],
            'document_type' => ['required', 'string', 'in:' . implode(',', $documentTypes)],
            'reference_type' => ['nullable', 'string', 'max:100'],
            'reference_id' => ['nullable', 'integer'],
            'file' => ['required', 'file', "mimes:{$mimes}", "max:{$maxKb}"],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $documentType = $this->input('document_type');

            if (! $documentType) {
                return;
            }

            $settings = OcrSetting::current();

            if (! $settings->enabled) {
                $validator->errors()->add('document_type', 'OCR is currently disabled. Enable it in OCR Settings first.');

                return;
            }

            if (! $settings->isDocumentTypeEnabled($documentType)) {
                $label = config("document-intelligence.document_types.{$documentType}", $documentType);
                $validator->errors()->add('document_type', "{$label} scanning is disabled. Enable it in OCR Settings first.");
            }
        });
    }
}
