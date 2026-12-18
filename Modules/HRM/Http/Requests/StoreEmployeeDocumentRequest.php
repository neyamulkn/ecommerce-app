<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreEmployeeDocumentRequest extends FormRequest
{
    /**
     * Fixed set of document categories — keep in sync with
     * DEFAULT_DOCUMENT_TYPES in DocumentsTab.jsx. The specific document
     * name (e.g. "John's National ID") is free text in the `title` field,
     * so "other" covers anything not in this preset list without needing
     * an admin-configurable type list.
     */
    public const TYPES = ['nid', 'passport', 'cv', 'appointment_letter', 'contract', 'certificate', 'experience_letter', 'other'];

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(self::TYPES)],
            'title' => ['required', 'string', 'max:190'],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,doc,docx', 'max:10240'],
            'expiry_date' => ['nullable', 'date'],
        ];
    }
}
