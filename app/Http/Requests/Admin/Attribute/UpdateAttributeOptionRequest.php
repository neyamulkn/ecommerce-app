<?php

namespace App\Http\Requests\Admin\Attribute;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAttributeOptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'label'      => ['required', 'string', 'max:150'],
            'value'      => ['nullable', 'string', 'max:150'],
            'icon'       => ['nullable', 'string', 'max:255'],
            'color'      => ['nullable', 'string', 'max:50'],
            'status'     => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
