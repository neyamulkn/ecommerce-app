<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ContactSubmissionBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = match ($this->input('action')) {
            'mark_read', 'mark_unread' => 'contacts-status',
            'delete' => 'contacts-delete',
            default => null,
        };

        return $permission !== null && (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['mark_read', 'mark_unread', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:contact_form_submissions,id'],
            'values' => ['sometimes', 'array'],
        ];
    }
}
