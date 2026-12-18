<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReviewBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = match ($this->input('action')) {
            'approve', 'reject', 'pending' => 'reviews-moderate',
            'delete' => 'reviews-delete',
            default => null,
        };

        return $permission !== null && (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['approve', 'reject', 'pending', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', Rule::exists('reviews', 'id')->whereNull('deleted_at')],
        ];
    }
}
