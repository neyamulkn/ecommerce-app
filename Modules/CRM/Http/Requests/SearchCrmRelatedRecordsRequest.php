<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SearchCrmRelatedRecordsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'related_entity' => ['required', Rule::in(['lead', 'customer'])],
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => ['nullable', 'integer'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'related_entity' => $this->route('related_entity'),
        ]);
    }
}
