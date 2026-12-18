<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CrmLeadReorderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'leads' => ['required', 'array', 'min:1', 'max:500'],
            'leads.*.id' => ['required', 'integer', 'distinct', 'exists:crm_leads,id'],
            'leads.*.status' => [
                'required',
                'string',
                'max:80',
                Rule::exists('crm_pipeline_stages', 'key')
                    ->where('entity_type', 'lead')
                    ->whereNull('deleted_at'),
            ],
            'leads.*.sort_order' => ['required', 'integer', 'min:0', 'max:10000'],
        ];
    }
}
