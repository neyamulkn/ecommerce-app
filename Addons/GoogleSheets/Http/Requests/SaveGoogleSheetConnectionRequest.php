<?php

namespace Addons\GoogleSheets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveGoogleSheetConnectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'sheet_url' => ['nullable', 'url', 'max:500'],
            'is_active' => ['required', 'boolean'],
            'lead_source' => ['nullable', 'string', 'max:100'],
            'lead_status' => ['nullable', 'string', 'max:100'],
            'lead_priority' => ['nullable', 'string', Rule::in(config('google-sheets.priorities', []))],
            'assigned_to' => ['nullable', 'integer', Rule::exists('users', 'id')],
            'store_unmapped_columns' => ['required', 'boolean'],
            'skip_duplicate_phone' => ['required', 'boolean'],
            'field_mappings' => ['present', 'array', 'max:100'],
            'field_mappings.*.column' => ['required', 'string', 'max:255', 'distinct'],
            'field_mappings.*.field' => ['required', 'string', Rule::in(array_keys(config('google-sheets.lead_fields', [])))],
            'field_mappings.*.custom_key' => ['nullable', 'required_if:field_mappings.*.field,custom', 'string', 'max:64', 'regex:/^[a-z0-9_]+$/'],
        ];
    }

    public function messages(): array
    {
        return [
            'field_mappings.*.column.distinct' => 'Each sheet column can be mapped only once.',
            'field_mappings.*.custom_key.required_if' => 'Enter a key for each custom field.',
            'field_mappings.*.custom_key.regex' => 'Custom field keys may contain lowercase letters, numbers and underscores only.',
        ];
    }

    public function validated($key = null, $default = null): mixed
    {
        $data = parent::validated($key, $default);

        if ($key === null && isset($data['field_mappings'])) {
            $data['field_mappings'] = collect($data['field_mappings'])
                ->map(fn (array $mapping) => [
                    'column' => trim($mapping['column']),
                    'field' => $mapping['field'],
                    'custom_key' => $mapping['field'] === 'custom' ? $mapping['custom_key'] : null,
                ])
                ->values()
                ->all();
        }

        return $data;
    }
}
