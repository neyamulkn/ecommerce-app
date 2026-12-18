<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SendTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'template_id' => ['required', 'integer', 'exists:communication_provider_templates,id'],
            'parameters' => ['nullable', 'array'],
            'parameters.*' => ['required', 'string', 'max:1024'],
        ];
    }
}
