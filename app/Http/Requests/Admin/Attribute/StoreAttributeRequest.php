<?php

namespace App\Http\Requests\Admin\Attribute;

use App\Models\Attribute;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreAttributeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'module_key'       => ['required', 'string', 'max:100'],
            'group_name'       => ['nullable', 'string', 'max:100'],
            'name'             => ['required', 'string', 'max:150'],
            'type'             => ['required', 'string', Rule::in(Attribute::TYPES)],
            'is_feature'       => ['boolean'],
            'placeholder'      => ['nullable', 'string', 'max:255'],
            'default_value'    => ['nullable', 'string', 'max:255'],
            'validation_rules' => ['nullable', 'array'],
            'is_required'      => ['boolean'],
            'is_filterable'    => ['boolean'],
            'is_searchable'    => ['boolean'],
            'show_in_listing'  => ['boolean'],
            'show_in_details'  => ['boolean'],
            'status'           => ['boolean'],
            'sort_order'       => ['nullable', 'integer', 'min:0'],
            'options'          => ['nullable', 'array', 'max:100'],
            'options.*'        => ['required', 'string', 'max:150', 'distinct:ignore_case'],
        ];
    }
}
