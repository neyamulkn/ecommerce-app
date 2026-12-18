<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveEmploymentTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $employmentType = $this->route('employmentType');
        $presenceRules = $employmentType ? ['sometimes', 'required'] : ['required'];

        return [
            'name' => [...$presenceRules, 'string', 'max:190'],
            'code' => [
                'sometimes',
                'nullable',
                'string',
                'max:50',
                Rule::unique('hrm_employment_types', 'code')->ignore($employmentType?->id),
            ],
            'has_probation_period' => ['sometimes', 'boolean'],
            'has_contract_end_date' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
