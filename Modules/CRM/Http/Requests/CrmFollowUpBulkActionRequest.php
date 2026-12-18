<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CrmFollowUpBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission(
            $this->input('action') === 'delete' ? 'crm-follow-ups-delete' : 'crm-follow-ups-edit'
        ) === true;
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['assign', 'delete'])],
            'selection' => ['required', 'array:mode,ids'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct'],
            'values' => ['sometimes', 'array:assigned_to'],
            'values.assigned_to' => [
                Rule::requiredIf($this->input('action') === 'assign'),
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where('user_type', 'admin'),
            ],
        ];
    }
}
