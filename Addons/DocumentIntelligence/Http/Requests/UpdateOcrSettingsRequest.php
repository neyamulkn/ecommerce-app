<?php

namespace Addons\DocumentIntelligence\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateOcrSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** An empty path means "find it automatically", stored as the plain command name. */
    protected function prepareForValidation(): void
    {
        $this->merge(['tesseract_path' => trim((string) $this->input('tesseract_path')) ?: 'tesseract']);
    }

    public function rules(): array
    {
        $availableProviders = collect(config('document-intelligence.providers', []))
            ->filter(fn ($provider) => $provider['available'] ?? false)
            ->keys();

        $documentTypeKeys = array_keys(config('document-intelligence.document_types', []));

        return [
            'enabled' => ['required', 'boolean'],
            'provider' => ['required', 'string', Rule::in($availableProviders)],
            // A full path is used when it exists on this server; otherwise TesseractLocator finds the binary itself.
            'tesseract_path' => ['required', 'string', 'max:255'],
            'language' => ['required', 'string', 'max:50'],
            'enabled_document_types' => ['required', 'array', 'min:1'],
            'enabled_document_types.*' => ['string', Rule::in($documentTypeKeys)],
            'confidence_threshold' => ['required', 'integer', 'min:0', 'max:100'],
            'manual_review_required' => ['required', 'boolean'],
            'auto_fill_enabled' => ['required', 'boolean'],
            'store_raw_text' => ['required', 'boolean'],
            'store_ocr_logs' => ['required', 'boolean'],
        ];
    }
}
