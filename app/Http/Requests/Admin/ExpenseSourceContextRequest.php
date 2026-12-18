<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ExpenseSourceContextRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission('expenses-create') || $this->user()?->hasPermission('expenses-edit');
    }

    public function rules(): array
    {
        return ['source_type' => ['required', 'string', 'max:50'], 'source_id' => ['required', 'integer', 'min:1']];
    }
}
