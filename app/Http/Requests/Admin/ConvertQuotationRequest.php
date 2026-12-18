<?php

namespace App\Http\Requests\Admin;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ConvertQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return ! $this->boolean('receive_payment')
            || (bool) $this->user()?->hasPermission('invoices-collect-payment');
    }

    public function rules(): array
    {
        return [
            'invoice_date' => ['required', 'date'],
            'due_date' => ['required', 'date', 'after_or_equal:invoice_date'],
            'action' => ['required', Rule::in(['draft', 'issue'])],
            'receive_payment' => ['nullable', 'boolean'],
            'payment' => ['required_if:receive_payment,true', 'array'],
            'payment.amount' => ['required_if:receive_payment,true', 'numeric', 'min:0.01'],
            'payment.date' => ['required_if:receive_payment,true', 'date'],
            'payment.method' => ['required_if:receive_payment,true', 'string', PaymentMethodDetails::allowedRule('receive')],
            'payment.reference_no' => ['nullable', 'string', 'max:120'],
            'payment.note' => ['nullable', 'string', 'max:1000'],
            'payment.meta' => ['nullable', 'array'],
            'payment.meta.payment_details' => ['nullable', 'array'],
            'payment.meta.payment_details.method_info' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if (! $this->boolean('receive_payment')) {
                return;
            }

            $document = $this->route('quotation') ?? $this->route('proposal');
            if ((float) $this->input('payment.amount', 0) > (float) $document?->total) {
                $validator->errors()->add('payment.amount', 'Received amount cannot exceed the document total.');
            }

            $details = $this->input('payment.meta.payment_details', []);
            foreach (PaymentMethodDetails::validationErrors(
                $this->input('payment.method'),
                $this->input('payment.reference_no'),
                is_array($details) ? $details : [],
            ) as $key => $message) {
                $validator->errors()->add(
                    $key === 'reference_no' ? 'payment.reference_no' : "payment.meta.{$key}",
                    $message,
                );
            }
        });
    }
}
