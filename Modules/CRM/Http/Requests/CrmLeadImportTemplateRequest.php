<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\CRM\Services\CrmLeadImportExportService;

class CrmLeadImportTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'columns' => ['sometimes', 'array', 'max:40'],
            'columns.*' => ['required', 'distinct', Rule::in(array_keys(CrmLeadImportExportService::IMPORT_FIELDS))],
        ];
    }
}
