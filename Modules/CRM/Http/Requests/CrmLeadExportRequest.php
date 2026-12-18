<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\CRM\Services\CrmLeadImportExportService;
use Modules\CRM\Services\CrmRecordService;

class CrmLeadExportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'scope' => ['required', Rule::in(['all', 'filtered', 'selected'])],
            'format' => ['required', Rule::in(['xlsx', 'csv'])],
            'columns' => ['required', 'array', 'min:1', 'max:40'],
            'columns.*' => ['required', 'distinct', Rule::in(array_keys(CrmLeadImportExportService::EXPORT_FIELDS))],
            'ids' => ['required_if:scope,selected', 'array', 'max:500'],
            'ids.*' => ['integer', 'distinct', 'exists:crm_leads,id'],
            'search' => ['nullable', 'string', 'max:255'],
            'lead_scope' => ['nullable', Rule::in(['active', 'converted', 'lost', 'all'])],
            'follow_up_timing' => ['nullable', Rule::in(CrmRecordService::LEAD_WORK_QUEUES)],
            'status' => ['nullable', 'string', 'max:100'],
            'source' => ['nullable', 'string', 'max:100'],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'tag' => ['nullable', 'string', 'max:100'],
            'assigned_to' => ['nullable', 'integer'],
            'interested_module' => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
        ];
    }
}
