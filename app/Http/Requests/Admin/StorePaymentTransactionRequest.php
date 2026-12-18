<?php

namespace App\Http\Requests\Admin;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePaymentTransactionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'invoice_id' => ['nullable', 'integer', 'exists:invoices,id'],
            'source_type' => ['nullable', 'string', 'max:50'],
            'source_id' => ['nullable', 'integer'],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:99999999.99'],
            'payment_currency' => ['nullable', 'string', 'max:10'],
            'method' => ['required', 'string', PaymentMethodDetails::allowedRule(['receive', 'pay', 'refund'])],
            'method_info' => ['nullable', 'string', 'max:500'],
            'type' => ['nullable', Rule::in(['payment', 'refund', 'adjustment', 'deposit', 'expense_payment'])],
            'direction' => ['nullable', Rule::in(['credit', 'debit'])],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'gateway_transaction_id' => ['nullable', 'string', 'max:255'],
            'gateway_response' => ['nullable', 'array'],
            'note' => ['nullable', 'string', 'max:1000'],
            'meta' => ['nullable', 'array'],
            'meta.payment_details' => ['nullable', 'array'],
            'meta.payment_details.method_info' => ['nullable', 'string', 'max:500'],
            'meta.payment_details.bank_name' => ['nullable', 'string', 'max:190'],
            'meta.payment_details.card_last_four' => ['nullable', 'string', 'max:4'],
            'meta.payment_details.cheque_no' => ['nullable', 'string', 'max:120'],
            'meta.payment_details.cheque_date' => ['nullable', 'date'],
            'paid_at' => ['nullable', 'date'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $details = $this->input('meta.payment_details', []);

        $this->merge([
            'method_info' => $this->input('method_info') ?: data_get($details, 'method_info'),
            'reference_no' => PaymentMethodDetails::reference(
                $this->input('method'),
                $this->input('reference_no'),
                is_array($details) ? $details : [],
            ),
        ]);
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if (! $this->filled('invoice_id') && ! $this->filled('source_id')) {
                $validator->errors()->add('invoice_id', 'Select an invoice or related record to collect payment.');
            }

            if ($this->filled('source_id') && ! $this->filled('source_type')) {
                $validator->errors()->add('source_type', 'Select the related record type.');
            }

            $details = $this->input('meta.payment_details', []);
            foreach (PaymentMethodDetails::validationErrors(
                $this->input('method'),
                $this->input('reference_no'),
                is_array($details) ? $details : [],
            ) as $key => $message) {
                $validator->errors()->add(
                    $key === 'reference_no' ? $key : "meta.{$key}",
                    $message,
                );
            }
        });
    }
}
