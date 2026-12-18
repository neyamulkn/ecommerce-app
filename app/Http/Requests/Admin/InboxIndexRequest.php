<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class InboxIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'source' => ['nullable', 'string', 'max:80'],
            'status' => ['nullable', Rule::in(['open', 'pending', 'resolved', 'closed'])],
            'assigned' => ['nullable', Rule::in(['mine', 'unassigned'])],
            'unread' => ['nullable', 'boolean'],
            'search' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:10', 'max:50'],
            'cursor' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
