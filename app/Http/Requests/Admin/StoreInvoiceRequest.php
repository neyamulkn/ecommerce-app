<?php

namespace App\Http\Requests\Admin;

use App\Services\FinanceSettingsService;
use App\Services\Invoice\CommercialItemCalculator;
use App\Services\Invoice\InvoiceTotalsCalculator;
use App\Support\PaymentMethodDetails;
use App\Support\RichTextSanitizer;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreInvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return ! $this->boolean('receive_payment')
            || (bool) $this->user()?->hasPermission('invoices-collect-payment');
    }

    public function rules(): array
    {
        return [
            'currency' => ['nullable', 'string', 'max:10', 'exists:currencies,code'],
            'exchange_rate' => ['nullable', 'numeric', 'min:0.00000001', 'max:999999999999', 'decimal:0,8'],
            'exchange_rate_date' => ['nullable', 'date'],
            'source_type' => ['required', 'string', 'max:50'],
            'source_id' => ['nullable', 'integer'],
            'customer_id' => ['nullable', 'required_unless:source_type,walk_in', 'integer', 'exists:customers,id'],
            'billing_name' => ['required', 'string', 'max:255'],
            'billing_email' => ['nullable', 'email', 'max:255'],
            'billing_phone' => ['nullable', 'string', 'max:50'],
            'billing_address' => ['nullable', 'string', 'max:2000'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'invoice_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:invoice_date'],

            'items' => ['required', 'array', 'min:1'],
            'items.*.title' => ['required', 'string', 'max:255'],
            'items.*.expense_id' => ['nullable', 'integer', 'min:1', 'distinct'],
            'items.*.description' => ['nullable', 'string', 'max:2000'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit' => ['nullable', 'string', 'max:30'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'items.*.discount_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'items.*.discount_value' => ['required', 'numeric', 'min:0'],
            'items.*.source_type' => ['nullable', 'string', 'max:50'],
            'items.*.source_id' => ['nullable', 'integer', 'min:1'],

            'discount_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'discount_value' => ['required', 'numeric', 'min:0'],
            'tax_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'tax_value' => ['required', 'numeric', 'min:0'],
            'additional_charge' => ['nullable', 'numeric', 'min:0'],
            'round_off' => ['nullable', 'numeric'],

            'action' => ['required', Rule::in(['draft', 'issue'])],

            'receive_payment' => ['nullable', 'boolean'],
            'payment' => ['required_if:receive_payment,true', 'array'],
            'payment.amount' => ['required_if:receive_payment,true', 'numeric', 'min:0.01'],
            'payment.date' => ['required_if:receive_payment,true', 'date'],
            'payment.method' => ['required_if:receive_payment,true', 'string', PaymentMethodDetails::allowedRule('receive')],
            'payment.method_info' => ['nullable', 'string', 'max:500'],
            'payment.reference_no' => ['nullable', 'string', 'max:120'],
            'payment.note' => ['nullable', 'string', 'max:1000'],
            'payment.meta' => ['nullable', 'array'],
            'payment.meta.payment_details' => ['nullable', 'array'],
            'payment.meta.payment_details.method_info' => ['nullable', 'string', 'max:500'],
            'payment.meta.payment_details.bank_name' => ['nullable', 'string', 'max:190'],
            'payment.meta.payment_details.card_last_four' => ['nullable', 'string', 'max:4'],
            'payment.meta.payment_details.cheque_no' => ['nullable', 'string', 'max:120'],
            'payment.meta.payment_details.cheque_date' => ['nullable', 'date'],

            'customer_note' => ['nullable', 'string', 'max:5000'],
            'internal_note' => ['nullable', 'string', 'max:5000'],
            'terms' => ['nullable', 'string', 'max:5000'],
            'attachments' => ['nullable', 'array'],
            'attachments.*' => ['file', 'max:10240'],
        ];
    }

    public function messages(): array
    {
        return [
            'items.*.title.required' => 'Item :position: Item name is required.',
            'items.*.quantity.required' => 'Item :position: Quantity is required.',
            'items.*.quantity.numeric' => 'Item :position: Quantity must be a number.',
            'items.*.quantity.min' => 'Item :position: Quantity must be at least :min.',
            'items.*.unit_price.required' => 'Item :position: Unit price is required.',
            'items.*.unit_price.numeric' => 'Item :position: Unit price must be a number.',
            'items.*.unit_price.min' => 'Item :position: Unit price cannot be negative.',
        ];
    }

    protected function prepareForValidation(): void
    {
        $isCreating = ! $this->route('invoice');
        $defaults = app(FinanceSettingsService::class)->invoiceDefaults();
        $normalized = [];

        if ($isCreating && filled($this->input('invoice_date')) && blank($this->input('due_date'))) {
            try {
                $normalized['due_date'] = CarbonImmutable::parse($this->input('invoice_date'))
                    ->addDays($defaults['due_days'])
                    ->toDateString();
            } catch (\Throwable) {
                // Let the date validation rules return the user-facing error.
            }
        }

        if ($isCreating && ! $this->exists('terms')) {
            $normalized['terms'] = $defaults['terms'] ?: null;
        }

        $terms = array_key_exists('terms', $normalized) ? $normalized['terms'] : $this->input('terms');
        if (($this->exists('terms') || array_key_exists('terms', $normalized))
            && (is_string($terms) || is_null($terms))) {
            $normalized['terms'] = RichTextSanitizer::sanitize($terms) ?: null;
        }

        if ($normalized) {
            $this->merge($normalized);
        }

        if (is_array($this->input('items'))) {
            $this->merge([
                'items' => collect($this->input('items'))->map(fn ($item): array => [
                    ...(is_array($item) ? $item : []),
                    'unit' => trim((string) data_get($item, 'unit')) ?: 'Item',
                    'discount_type' => data_get($item, 'discount_type', 'fixed'),
                    'discount_value' => data_get($item, 'discount_value', 0),
                    'tax_type' => 'percentage',
                    'tax_value' => 0,
                ])->all(),
            ]);
        }

        $payment = $this->input('payment');

        if (! is_array($payment)) {
            return;
        }

        $details = data_get($payment, 'meta.payment_details', []);
        $payment['method_info'] = $payment['method_info'] ?? data_get($details, 'method_info');
        $payment['reference_no'] = PaymentMethodDetails::reference(
            $payment['method'] ?? null,
            $payment['reference_no'] ?? null,
            is_array($details) ? $details : [],
        );

        $this->merge(['payment' => $payment]);
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($validator->errors()->hasAny([
                'items',
                'items.*.quantity',
                'items.*.unit_price',
                'items.*.discount_type',
                'items.*.discount_value',
                'discount_type',
                'discount_value',
                'tax_type',
                'tax_value',
                'additional_charge',
                'round_off',
            ])) {
                return;
            }

            $items = $this->input('items', []);
            $itemCalculator = app(CommercialItemCalculator::class);
            $discountErrors = $itemCalculator->discountValidationErrors($items);
            foreach ($discountErrors as $key => $message) {
                $validator->errors()->add($key, $message);
            }
            if ($discountErrors !== []) {
                return;
            }

            $lineTotal = $itemCalculator->totals($items)['line_total'];
            $discountType = (string) $this->input('discount_type');
            $discountValue = (float) $this->input('discount_value', 0);
            $discountAmount = $discountType === 'percentage'
                ? round($lineTotal * $discountValue / 100, 2)
                : round($discountValue, 2);

            if (($discountType === 'percentage' && $discountValue > 100) || $discountAmount > $lineTotal) {
                $validator->errors()->add(
                    'discount_value',
                    $discountType === 'percentage'
                        ? 'Discount percentage cannot exceed 100%.'
                        : 'Additional discount cannot exceed the invoice item total.'
                );

                return;
            }
            if ($this->input('tax_type') === 'percentage' && (float) $this->input('tax_value', 0) > 100) {
                $validator->errors()->add('tax_value', 'Tax percentage cannot exceed 100%.');

                return;
            }

            $totals = app(InvoiceTotalsCalculator::class)->calculate(
                items: $items,
                discountType: $discountType,
                discountValue: $discountValue,
                taxType: (string) $this->input('tax_type'),
                taxValue: (float) $this->input('tax_value', 0),
                additionalCharge: (float) $this->input('additional_charge', 0),
                roundOff: (float) $this->input('round_off', 0),
            );

            $receivingPayment = $this->boolean('receive_payment');
            if ($receivingPayment && $validator->errors()->has('payment.amount')) {
                return;
            }

            $paymentAmount = $receivingPayment ? (float) $this->input('payment.amount', 0) : 0;
            $invoice = $this->route('invoice');
            $alreadyPaid = (float) ($invoice?->paid_amount ?? 0);
            $needsDueDate = $receivingPayment
                ? $totals['total'] - $alreadyPaid - $paymentAmount > 0.009
                : ($invoice ? (float) $invoice->due_amount > 0.009 : true);

            if ($needsDueDate && blank($this->input('due_date'))) {
                $validator->errors()->add('due_date', 'The due date is required when an invoice has an outstanding balance.');
            }

            if ($needsDueDate && $this->input('source_type') === 'walk_in'
                && blank($this->input('billing_phone')) && blank($this->input('billing_email'))) {
                $validator->errors()->add('billing_phone', 'Add a phone number or email when a walk-in invoice has an outstanding balance.');
            }

            if ($receivingPayment && $paymentAmount > $totals['total']) {
                $validator->errors()->add('payment.amount', 'Received amount cannot exceed the invoice total.');
            }
        });

        $validator->after(function ($validator): void {
            if (! $this->boolean('receive_payment')) {
                return;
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
