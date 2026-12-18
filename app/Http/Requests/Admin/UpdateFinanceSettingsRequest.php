<?php

namespace App\Http\Requests\Admin;

use App\Services\FinanceSettingsService;
use App\Support\RichTextSanitizer;
use Illuminate\Foundation\Http\FormRequest;

class UpdateFinanceSettingsRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $normalizer = app(FinanceSettingsService::class);
        $prefixes = [];

        foreach (FinanceSettingsService::PREFIX_FIELDS as $field) {
            if ($this->has($field)) {
                $prefixes[$field] = $normalizer->normalizePrefix((string) $this->input($field));
            }
        }

        $terms = [];
        foreach (['invoice_terms', 'quotation_terms', 'proposal_terms'] as $field) {
            if ($this->has($field)) {
                $terms[$field] = RichTextSanitizer::sanitize($this->input($field)) ?: null;
            }
        }

        $this->merge([...$prefixes, ...$terms]);
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $prefixRules = ['required', 'string', 'max:11', 'regex:/^[A-Za-z0-9][A-Za-z0-9-]*$/'];

        return [
            'invoice_prefix' => $prefixRules,
            'invoice_due_days' => ['required', 'integer', 'min:0', 'max:365'],
            'invoice_terms' => ['nullable', 'string', 'max:5000'],
            'quotation_prefix' => $prefixRules,
            'quotation_validity_days' => ['required', 'integer', 'min:1', 'max:365'],
            'quotation_terms' => ['nullable', 'string', 'max:5000'],
            'proposal_prefix' => $prefixRules,
            'proposal_validity_days' => ['required', 'integer', 'min:1', 'max:365'],
            'proposal_terms' => ['nullable', 'string', 'max:10000'],
            'expense_prefix' => $prefixRules,
            'expense_due_days' => ['required', 'integer', 'min:0', 'max:365'],
            'enable_customer_charges' => ['sometimes', 'boolean'],
            'customer_charge_method' => ['sometimes', 'in:whole_expense'],
            'customer_charge_invoice_creation' => ['sometimes', 'in:manual,automatic'],
            'customer_charge_invoice_status' => ['sometimes', 'in:draft,issued'],
            'payment_prefix' => $prefixRules,
            'supplier_prefix' => $prefixRules,
            'supplier_payment_terms_days' => ['required', 'integer', 'min:0', 'max:365'],
        ];
    }

    public function messages(): array
    {
        $messages = [
            '*.regex' => 'Use only letters, numbers, and hyphens. The prefix must start with a letter or number.',
        ];

        foreach (FinanceSettingsService::PREFIX_FIELDS as $field) {
            $messages["{$field}.max"] = 'The prefix may contain up to 11 characters, including the trailing hyphen.';
        }

        return $messages;
    }
}
