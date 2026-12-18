<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMetaTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'account_id' => ['required', 'integer', 'exists:communication_accounts,id'],
            'name' => ['required', 'string', 'max:512', 'regex:/^[a-z0-9_]+$/'],
            'category' => ['required', Rule::in(['UTILITY', 'MARKETING', 'AUTHENTICATION'])],
            'language' => ['required', 'string', 'max:10'],
            'parameter_format' => ['nullable', Rule::in(['named', 'positional'])],
            'body' => ['nullable', 'required_unless:category,AUTHENTICATION', 'string', 'max:1024'],
            'body_examples' => ['sometimes', 'array'],
            'body_examples.*' => ['required', 'string', 'max:100'],
            'footer' => ['nullable', 'string', 'max:60'],
            'add_security_recommendation' => ['nullable', 'boolean'],
            'code_expiration_minutes' => [
                'nullable',
                'required_if:category,AUTHENTICATION',
                'integer',
                'between:1,90',
            ],
        ];
    }
}
