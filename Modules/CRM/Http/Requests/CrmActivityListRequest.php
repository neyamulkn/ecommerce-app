<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\CRM\Services\CrmRecordService;

class CrmActivityListRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        if ($this->route('entity') === 'leads') {
            return [
                'follow_up_timing' => ['nullable', Rule::in(CrmRecordService::LEAD_WORK_QUEUES)],
            ];
        }

        if ($this->route('entity') === 'follow-ups') {
            return [
                'follow_up_scope' => ['nullable', Rule::in(['pending', 'today', 'overdue', 'upcoming', 'assigned'])],
            ];
        }

        if (! in_array($this->route('entity'), ['notes', 'documents'], true)) {
            return [];
        }

        return [
            'search' => ['nullable', 'string', 'max:3000'],
            'created_by' => ['nullable', 'integer', 'min:1'],
            'uploaded_by' => ['nullable', 'integer', 'min:1'],
            'related_entity' => ['nullable', 'required_with:related_id', Rule::in(['lead', 'customer'])],
            'related_id' => ['nullable', 'integer', 'min:1'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', Rule::when($this->filled('date_from'), ['after_or_equal:date_from'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ];
    }
}
