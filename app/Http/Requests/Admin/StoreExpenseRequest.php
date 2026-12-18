<?php

namespace App\Http\Requests\Admin;

use App\Models\Supplier;
use App\Services\FinanceSettingsService;
use App\Services\Invoice\InvoiceTotalsCalculator;
use App\Support\PaymentMethodDetails;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        $basePermission = $this->route('expense') ? 'expenses-edit' : 'expenses-create';

        if (! $user?->hasPermission($basePermission)) {
            return false;
        }

        if ($this->input('action') === 'approve' && ! $user->hasPermission('expenses-approve')) {
            return false;
        }

        return ! $this->boolean('pay_now') || $user->hasPermission('expenses-pay');
    }

    public function rules(): array
    {
        return [
            'module_key' => ['nullable', 'string', 'max:50'],
            'source_type' => ['required_with:source_id', 'nullable', 'string', 'max:50'],
            'source_id' => ['required_with:source_type', 'nullable', 'integer', 'min:1'],
            'is_billable' => ['nullable', 'boolean'],
            'charge_amount' => ['nullable', 'numeric', 'min:0.01', 'max:9999999999999.99'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'supplier_name' => ['nullable', 'string', 'max:255'],
            'paid_to' => ['required_without:supplier_id', 'nullable', 'string', 'max:255'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'expense_date' => ['required', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:expense_date'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.category_id' => ['required_without:items.*.custom_category_name', 'nullable', 'integer', 'exists:expense_categories,id'],
            'items.*.custom_category_name' => ['required_without:items.*.category_id', 'nullable', 'string', 'max:255'],
            'items.*.item_name' => ['required', 'string', 'max:255'],
            'items.*.description' => ['nullable', 'string', 'max:2000'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'discount_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'discount_value' => ['required', 'numeric', 'min:0'],
            'tax_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'tax_value' => ['required', 'numeric', 'min:0'],
            'additional_charge' => ['nullable', 'numeric', 'min:0'],
            'round_off' => ['nullable', 'numeric'],
            'action' => ['required', Rule::in(['draft', 'approve'])],
            'pay_now' => ['nullable', 'boolean'],
            'payment' => ['required_if:pay_now,true', 'array'],
            'payment.amount' => ['required_if:pay_now,true', 'numeric', 'min:0.01'],
            'payment.date' => ['required_if:pay_now,true', 'date'],
            'payment.method' => ['required_if:pay_now,true', 'string', PaymentMethodDetails::allowedRule('pay')],
            'payment.method_info' => ['nullable', 'string', 'max:500'],
            'payment.reference_no' => ['nullable', 'string', 'max:120'],
            'payment.note' => ['nullable', 'string', 'max:1000'],
            'payment.meta' => ['nullable', 'array'],
            'payment.meta.payment_details' => ['nullable', 'array'],
            'payment.meta.payment_details.method_info' => ['nullable', 'string', 'max:500'],
            'attachments' => ['nullable', 'array'],
            'attachments.*' => ['file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240'],
            'payment_attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240'],
            'internal_note' => ['nullable', 'string', 'max:5000'],
        ];
    }

    public function messages(): array
    {
        return [
            'items.*.category_id.required' => 'Item :position: Expense category is required.',
            'items.*.item_name.required' => 'Item :position: Item name is required.',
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
        if (! $this->route('expense') && filled($this->input('expense_date')) && blank($this->input('due_date'))) {
            try {
                $supplierDueDays = $this->filled('supplier_id')
                    ? Supplier::query()->whereKey($this->integer('supplier_id'))->value('payment_terms_days')
                    : null;
                $dueDays = $supplierDueDays ?? app(FinanceSettingsService::class)->expenseDefaults()['due_days'];
                $this->merge([
                    'due_date' => CarbonImmutable::parse($this->input('expense_date'))
                        ->addDays($dueDays)
                        ->toDateString(),
                ]);
            } catch (\Throwable) {
                // Let the date validation rules return the user-facing error.
            }
        }

        $items = $this->input('items');
        $payment = $this->input('payment');
        if (is_string($items)) {
            $items = json_decode($items, true);
        }
        if (is_string($payment)) {
            $payment = json_decode($payment, true);
        }

        $normalized = [];
        if (is_array($items)) {
            $normalized['items'] = $items;
        }
        if (is_array($payment)) {
            $normalized['payment'] = $payment;
        }
        if ($normalized) {
            $this->merge($normalized);
        }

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
            if ($validator->errors()->hasAny(['items', 'discount_type', 'discount_value', 'tax_type', 'tax_value'])) {
                return;
            }

            $subtotal = round(collect($this->input('items', []))->sum(fn (array $item) => (float) ($item['quantity'] ?? 0) * (float) ($item['unit_price'] ?? 0)), 2);
            $discountValue = (float) $this->input('discount_value', 0);
            $discountAmount = $this->input('discount_type') === 'percentage' ? round($subtotal * $discountValue / 100, 2) : $discountValue;
            if (($this->input('discount_type') === 'percentage' && $discountValue > 100) || $discountAmount > $subtotal) {
                $validator->errors()->add('discount_value', 'Discount cannot exceed the expense subtotal.');

                return;
            }

            $taxable = $subtotal - $discountAmount;
            $taxValue = (float) $this->input('tax_value', 0);
            $taxAmount = $this->input('tax_type') === 'percentage' ? round($taxable * $taxValue / 100, 2) : $taxValue;
            $rawTotal = $taxable + $taxAmount + (float) $this->input('additional_charge', 0) + (float) $this->input('round_off', 0);
            if ($rawTotal < 0) {
                $validator->errors()->add('round_off', 'The expense total cannot be negative.');

                return;
            }

            $totals = app(InvoiceTotalsCalculator::class)->calculate(
                items: array_map(fn (array $item) => [
                    'quantity' => $item['quantity'] ?? 0,
                    'unit_price' => $item['unit_price'] ?? 0,
                ], $this->input('items', [])),
                discountType: (string) $this->input('discount_type'),
                discountValue: $discountValue,
                taxType: (string) $this->input('tax_type'),
                taxValue: $taxValue,
                additionalCharge: (float) $this->input('additional_charge', 0),
                roundOff: (float) $this->input('round_off', 0),
            );

            $payingNow = $this->boolean('pay_now');
            $paymentAmountIsValid = ! $payingNow || ! $validator->errors()->has('payment.amount');
            $paymentAmount = $payingNow && $paymentAmountIsValid
                ? (float) $this->input('payment.amount', 0)
                : 0;
            $expense = $this->route('expense');
            $alreadyPaid = (float) ($expense?->paid_amount ?? 0);
            $needsDueDate = $payingNow || $expense
                ? $paymentAmountIsValid && $totals['total'] - $alreadyPaid - $paymentAmount > 0.009
                : true;

            if ($totals['total'] + 0.009 < $alreadyPaid) {
                $validator->errors()->add('items', 'The expense total cannot be less than the paid amount. Cancel the excess payment first.');
            }

            if ($needsDueDate && blank($this->input('due_date'))) {
                $validator->errors()->add('due_date', 'The due date is required when an expense has an outstanding balance.');
            }

            if ($payingNow && $paymentAmount + $alreadyPaid > $totals['total'] + 0.009) {
                $validator->errors()->add('payment.amount', 'Payment amount cannot exceed the remaining expense balance.');
            }

            if ($payingNow) {
                $details = $this->input('payment.meta.payment_details', []);
                foreach (PaymentMethodDetails::validationErrors($this->input('payment.method'), $this->input('payment.reference_no'), is_array($details) ? $details : []) as $key => $message) {
                    $validator->errors()->add($key === 'reference_no' ? 'payment.reference_no' : "payment.meta.{$key}", $message);
                }
            }
        });
    }
}
