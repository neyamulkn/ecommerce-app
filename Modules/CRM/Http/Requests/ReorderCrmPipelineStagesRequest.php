<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReorderCrmPipelineStagesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'stage_ids' => ['required', 'array', 'min:1', 'max:200'],
            'stage_ids.*' => ['required', 'integer', 'distinct'],
        ];
    }
}
