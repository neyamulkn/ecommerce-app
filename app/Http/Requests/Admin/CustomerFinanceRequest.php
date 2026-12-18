<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerFinanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        $permission = match ($this->input('section') ?: 'invoices') {
            'invoices' => 'invoices',
            'expenses' => 'expenses',
            default => 'customers',
        };

        return $user?->hasPermission('customers') && $user->hasPermission($permission);
    }

    public function rules(): array
    {
        $statuses = match ($this->input('section') ?: 'invoices') {
            'transactions' => ['pending', 'completed', 'failed', 'cancelled', 'refunded'],
            'expenses' => ['draft', 'approved', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled', 'void'],
            default => ['draft', 'sent', 'unpaid', 'partial', 'paid', 'outstanding', 'overdue', 'cancelled', 'void'],
        };

        return [
            'section' => ['nullable', Rule::in(['invoices', 'transactions', 'expenses'])],
            'search' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', Rule::in($statuses)],
            'type' => ['nullable', Rule::in(['payment', 'deposit', 'refund', 'adjustment', 'expense_payment'])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', ...($this->filled('date_from') ? ['after_or_equal:date_from'] : [])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
