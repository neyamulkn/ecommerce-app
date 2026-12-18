<?php

namespace App\Services\Expense;

use App\Models\Expense;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\User;
use App\Services\FinanceSettingsService;
use App\Services\Invoice\InvoiceManager;
use App\Services\Invoice\InvoiceSourceResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ExpenseBillingService
{
    public function __construct(
        private readonly InvoiceManager $invoices,
        private readonly FinanceSettingsService $settings,
        private readonly InvoiceSourceResolver $sources,
    ) {}

    public function validateExpenseUpdate(Expense $expense, array $data, ?Model $source): void
    {
        if (! $expense->billedItem()->whereHas('invoice', fn ($query) => $query->whereNotIn('status', ['cancelled', 'void']))->exists()) {
            return;
        }

        $customerId = $source instanceof Customer ? $source->getKey() : $source?->getAttribute('customer_id');
        if ((int) $customerId !== (int) $expense->customer_id
            || ! filter_var($data['is_billable'] ?? false, FILTER_VALIDATE_BOOLEAN)
            || round((float) ($data['charge_amount'] ?? 0), 2) !== round((float) $expense->charge_amount, 2)) {
            throw ValidationException::withMessages([
                'is_billable' => 'Keep the customer and invoiced charge unchanged while editing this expense.',
            ]);
        }
    }

    public function draftInvoices(Expense $expense, User $user): Builder
    {
        return Invoice::query()->visibleTo($user)
            ->where('customer_id', $expense->customer_id)->where('currency', $expense->currency)
            ->where('status', 'draft')->where('paid_amount', 0)
            ->where(fn ($q) => $q->whereNull('source_type')->orWhere('source_type', 'customer'))
            ->whereDoesntHave('items.allocations');
    }

    public function validateInvoiceItems(?Invoice $invoice, array $data): void
    {
        $linked = $invoice ? $invoice->items()->whereNotNull('expense_id')->get()->keyBy('expense_id') : collect();
        foreach ($data['items'] as $item) {
            if (empty($item['expense_id'])) {
                continue;
            }
            $original = $linked->get($item['expense_id']);
            if (! $original || (int) $data['customer_id'] !== (int) $invoice->customer_id
                || ! in_array($data['source_type'], ['customer', 'walk_in'], true)) {
                throw ValidationException::withMessages(['items' => 'Expense charges must stay on their linked customer invoice. Use Add to Invoice from the expense.']);
            }
            if ((float) $item['quantity'] !== 1.0 || round((float) $item['unit_price'], 2) !== round((float) $original->unit_price, 2)
                || (float) $item['discount_value'] !== 0.0 || ! empty($item['source_type'])) {
                throw ValidationException::withMessages(['items' => 'Keep the linked expense charge amount unchanged, or remove the expense row.']);
            }
        }
    }

    public function addToInvoice(Expense $expense, ?int $invoiceId, User $user): Invoice
    {
        return DB::transaction(function () use ($expense, $invoiceId, $user): Invoice {
            $expense = Expense::query()->lockForUpdate()->findOrFail($expense->id);
            if ($expense->status !== 'approved' || ! $expense->is_billable || ! $expense->customer_id || $expense->charge_amount <= 0) {
                throw ValidationException::withMessages(['expense' => 'Only approved customer charges can be added to an invoice.']);
            }
            $item = $expense->billedItem()->with('invoice')->first();
            if ($item && $item->invoice && ! in_array($item->invoice->status, ['cancelled', 'void'], true)) {
                throw ValidationException::withMessages(['expense' => 'This expense has already been added to an invoice.']);
            }
            if ($item) {
                $item->update(['expense_id' => null]);
            }

            if ($invoiceId) {
                $invoice = $this->draftInvoices($expense, $user)->lockForUpdate()->find($invoiceId);
                if (! $invoice) {
                    throw ValidationException::withMessages(['invoice_id' => 'Select an unpaid draft invoice for the same customer and currency.']);
                }
            } else {
                $resolved = $this->sources->resolve('customer', $expense->customer_id, $user);
                $defaults = $this->settings->invoiceDefaults();
                $invoice = Invoice::create([
                    ...Arr::only($resolved, ['customer_id', 'source_type', 'source_id', 'billing_name', 'billing_email', 'billing_phone', 'billing_address']),
                    'invoice_no' => $this->invoices->nextInvoiceNo(),
                    'currency' => $expense->currency, 'status' => 'draft', 'payment_status' => 'unpaid',
                    'issue_date' => today(), 'due_date' => today()->addDays($defaults['due_days'] ?? 7),
                    'discount_type' => 'fixed', 'discount_value' => 0, 'tax_type' => 'fixed', 'tax_value' => 0,
                    'terms' => $defaults['terms'] ?: null, 'created_by' => $user->id,
                ]);
            }
            $titles = $expense->items()->pluck('item_name')->filter()->join(', ');
            $source = $expense->source;
            $sourceReference = $source?->getAttribute('order_number') ?: $source?->getAttribute('invoice_no');
            $invoice->items()->create([
                'expense_id' => $expense->id, 'title' => $titles ?: 'Customer expense charge',
                'description' => 'Expense '.$expense->expense_no.($sourceReference ? ' · '.$sourceReference : ''), 'quantity' => 1,
                'unit_price' => $expense->charge_amount, 'total' => $expense->charge_amount,
                'discount_type' => 'fixed', 'discount_value' => 0, 'discount' => 0, 'tax' => 0, 'service_fee' => 0,
                'sort_order' => (int) $invoice->items()->max('sort_order') + 1,
                'meta' => ['unit' => 'Item', 'expense_no' => $expense->expense_no, 'source_reference' => $sourceReference],
            ]);

            $invoice = $this->invoices->recalculateFromStoredItems($invoice);
            if (! $invoiceId && $this->settings->all()['customer_charge_invoice_status'] === 'issued') {
                $invoice = $this->invoices->markSent($invoice, $user->id);
            }

            return $invoice;
        });
    }

    public function createAutomatically(Expense $expense, ?int $userId): void
    {
        if ($expense->status !== 'approved' || ! $expense->is_billable
            || $this->settings->all()['customer_charge_invoice_creation'] !== 'automatic') {
            return;
        }

        if ($expense->billedItem()->whereHas('invoice', fn ($query) => $query->whereNotIn('status', ['cancelled', 'void']))->exists()) {
            return;
        }

        $user = User::find($userId);
        if (! $user || ! $user->hasPermission('invoices-create')) {
            throw ValidationException::withMessages(['is_billable' => 'Automatic customer invoicing requires invoice creation permission.']);
        }

        $this->addToInvoice($expense, null, $user);
    }
}
