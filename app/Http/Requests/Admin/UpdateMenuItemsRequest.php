<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMenuItemsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'menuItems' => ['present', 'array'],
            'menuItems.*.id' => ['required', 'integer'],
            'menuItems.*.depth' => ['required', 'integer', 'min:0'],
            'menuItems.*.parent_id' => ['nullable', 'integer'],
            'menuItems.*.title' => ['required', 'string', 'max:255'],
            'menuItems.*.url' => ['nullable', 'string', 'max:2048'],
            'menuItems.*.image_url' => ['nullable', 'string', 'max:2048'],
            'menuItems.*.target' => ['nullable'],
            'menuItems.*.mega' => ['nullable', 'boolean'],
            'menuItems.*.mega_column' => ['nullable', 'integer', 'min:1'],
        ];
    }
}
