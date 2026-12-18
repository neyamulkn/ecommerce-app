<?php

namespace Addons\GoogleSheets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class GoogleSheetWebhookRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'test' => ['sometimes', 'boolean'],
            'headers' => ['sometimes', 'array', 'max:200'],
            'headers.*' => ['nullable', 'string', 'max:255'],
            'row_key' => ['exclude_if:test,true', 'required', 'string', 'max:191'],
            'sheet_name' => ['nullable', 'string', 'max:255'],
            'row_number' => ['nullable', 'integer', 'min:1'],
            'values' => ['exclude_if:test,true', 'required', 'array', 'max:200'],
            'values.*' => ['nullable'],
        ];
    }
}
