<?php

namespace App\Services\Invoice;

use App\Events\InvoiceFirstPaymentReceived;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\PaymentTransaction;
use App\Services\CurrencyService;
use App\Services\DocumentCurrencyService;
use App\Services\FinanceSettingsService;
use App\Support\AddressFormatter;
use App\Support\UniqueIdGenerator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InvoiceManager
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly FinanceSettingsService $financeSettings,
        private readonly DocumentCurrencyService $documentCurrencies,
    ) {}

    public function recordPayment(Invoice $invoice, array $data): PaymentTransaction
    {
        $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);

        if (in_array($invoice->status, ['cancelled', 'void'], true)) {
            throw ValidationException::withMessages([
                'invoice_id' => 'A cancelled or void invoice cannot receive payments.',
            ]);
        }

        $type = $data['type'] ?? 'payment';
        $direction = $type === 'adjustment'
            ? ($data['direction'] ?? 'credit')
            : PaymentTransaction::directionForType($type);
        $amount = (float) ($data['amount'] ?? 0);

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => 'Payment amount must be greater than zero.',
            ]);
        }

        if ($type === 'payment' && $amount > (float) $invoice->due_amount) {
            throw ValidationException::withMessages([
                'amount' => 'Payment amount cannot be greater than the invoice due amount.',
            ]);
        }

        $payment = $invoice->payments()->create([
            'source_type' => $invoice->source_type,
            'source_id' => $invoice->source_id,
            'module_key' => $data['module_key'] ?? $invoice->module_key,
            'customer_id' => $data['customer_id'] ?? $invoice->customer_id,
            'type' => $type,
            'direction' => $direction,
            'amount' => $amount,
            'currency' => $this->currencies->resolveCode($invoice->currency),
            'method' => $data['method'] ?? null,
            'method_info' => $data['method_info'] ?? data_get($data, 'meta.payment_details.method_info'),
            'status' => $data['status'] ?? 'completed',
            'reference_no' => $data['reference_no'] ?? $data['reference'] ?? null,
            'gateway_transaction_id' => $data['gateway_transaction_id'] ?? null,
            'gateway_response' => $data['gateway_response'] ?? null,
            'paid_at' => $data['paid_at'] ?? now(),
            'received_by' => $data['received_by'] ?? null,
            'note' => $data['note'] ?? null,
            'meta' => $data['meta'] ?? null,
        ]);

        $this->syncPaymentTotals($invoice);

        return $payment;
    }

    /**
     * Create one active invoice for a module-owned financial record.
     *
     * The module maps its record to invoice fields. Core owns numbering,
     * duplicate protection, shared defaults, and payment totals.
     *
     * @param  array<string, mixed>  $attributes
     * @param  array<int, array<string, mixed>>  $items
     */
    public function createForSource(
        Model $source,
        array $attributes,
        array $items,
        ?int $createdBy = null,
    ): Invoice {
        return DB::transaction(function () use ($source, $attributes, $items, $createdBy): Invoice {
            $source = $source->newQuery()->lockForUpdate()->findOrFail($source->getKey());
            $sourceType = $source->getMorphClass();

            $existingInvoice = Invoice::query()
                ->where('source_type', $sourceType)
                ->where('source_id', $source->getKey())
                ->whereNotIn('status', ['cancelled', 'void'])
                ->first();

            if ($existingInvoice) {
                return $this->syncPaymentTotals($existingInvoice);
            }

            $total = round((float) ($attributes['total'] ?? 0), 2);
            $paidAmount = round((float) ($attributes['paid_amount'] ?? 0), 2);
            $dueDate = $attributes['due_date'] ?? null;
            $status = $attributes['status'] ?? 'draft';

            $invoice = Invoice::query()->create(array_replace($attributes, [
                'invoice_no' => $this->nextInvoiceNo(),
                'source_type' => $sourceType,
                'source_id' => $source->getKey(),
                'currency' => $this->currencies->resolveCode($attributes['currency'] ?? null),
                'total' => $total,
                'paid_amount' => $paidAmount,
                'due_amount' => max(0, round($total - $paidAmount, 2)),
                'status' => $status,
                'payment_status' => $this->paymentStatus($total, $paidAmount, $dueDate),
                'issue_date' => $attributes['issue_date'] ?? now(business_timezone())->toDateString(),
                'terms' => array_key_exists('terms', $attributes)
                    ? $attributes['terms']
                    : ($this->financeSettings->invoiceDefaults()['terms'] ?: null),
                'issued_at' => $status === 'draft' ? null : ($attributes['issued_at'] ?? now()),
                'created_by' => $createdBy,
            ]));

            foreach ($items as $index => $item) {
                $invoice->items()->create(array_replace($item, [
                    'module_key' => $item['module_key'] ?? $invoice->module_key,
                    'sort_order' => $item['sort_order'] ?? $index,
                ]));
            }

            PaymentTransaction::query()
                ->where('source_type', $sourceType)
                ->where('source_id', $source->getKey())
                ->whereNull('invoice_id')
                ->update(['invoice_id' => $invoice->id]);

            return $this->syncPaymentTotals($invoice);
        });
    }

    public function syncPaymentTotals(Invoice $invoice): Invoice
    {
        $totals = $invoice->payments()
            ->selectRaw('COUNT(*) as transaction_count')
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) as completed_count")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'completed' AND direction = 'credit' THEN amount ELSE 0 END), 0) as credit_amount")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'completed' AND direction = 'debit' THEN amount ELSE 0 END), 0) as debit_amount")
            ->first();

        $netPaid = (int) $totals->transaction_count > 0
            ? max(0, round((float) $totals->credit_amount - (float) $totals->debit_amount, 2))
            : (float) $invoice->paid_amount;
        $total = (float) $invoice->total;
        $isCancelled = in_array($invoice->status, ['cancelled', 'void'], true);
        $dueAmount = $isCancelled ? 0 : max(0, round($total - $netPaid, 2));
        $paymentStatus = $this->paymentStatus($total, $netPaid, $invoice->due_date?->toDateString());
        $isFirstPayment = (float) $invoice->paid_amount <= 0 && $netPaid > 0;

        $invoice->forceFill([
            'status' => (int) $totals->completed_count > 0 && $invoice->status === 'draft' ? 'sent' : $invoice->status,
            'currency_snapshot' => $this->documentCurrencies->paymentSnapshot($invoice, $netPaid, $dueAmount),
            'paid_amount' => $netPaid,
            'due_amount' => $dueAmount,
            'due_date' => $dueAmount > 0 ? $invoice->due_date : null,
            'payment_status' => $paymentStatus,
            'paid_at' => $paymentStatus === 'paid' ? ($invoice->paid_at ?: now()) : null,
        ])->save();


        if ($isFirstPayment) {
            event(new InvoiceFirstPaymentReceived((int) $invoice->id));
        }

        return $invoice->refresh();
    }

    public function setDueDate(Invoice $invoice, ?string $dueDate): Invoice
    {
        $hasOutstandingBalance = ! in_array($invoice->status, ['cancelled', 'void'], true)
            && (float) $invoice->due_amount > 0;

        $invoice->forceFill([
            'due_date' => $hasOutstandingBalance
                ? ($dueDate ?: $invoice->due_date?->toDateString() ?: $this->defaultDueDate())
                : null,
        ])->save();

        return $this->syncPaymentTotals($invoice);
    }

    public function markSent(Invoice $invoice, ?int $userId = null): Invoice
    {
        if (in_array($invoice->status, ['cancelled', 'void'], true)) {
            return $invoice;
        }

        $invoice->forceFill([
            'status' => 'sent',
            'issued_at' => $invoice->issued_at ?? now(),
            'issued_by' => $invoice->issued_by ?? $userId,
            'meta' => array_merge($invoice->meta ?? [], [
                'sent_at' => $invoice->meta['sent_at'] ?? now()->toISOString(),
            ]),
        ])->save();

        return $this->syncPaymentTotals($invoice);
    }

    public function deleteDraft(Invoice $invoice): void
    {
        $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);

        if ($invoice->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => 'Only draft invoices can be deleted. Cancel or void an issued invoice instead.',
            ]);
        }

        if ($invoice->payments()->exists()) {
            throw ValidationException::withMessages([
                'status' => 'This invoice has payment records and cannot be deleted.',
            ]);
        }


        $invoice->delete();
    }

    public function deleteWhenEligible(Invoice $invoice): void
    {
        $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);

        $hasPaymentHistory = $invoice->payments()->exists();

        if ($hasPaymentHistory && ! in_array($invoice->status, ['cancelled', 'void'], true)) {
            throw ValidationException::withMessages([
                'status' => 'An invoice with payment history must be cancelled before it can be deleted.',
            ]);
        }

        $invoice->delete();
    }

    public function bulkAction(array $payload): array
    {
        $action = $payload['action'];
        $ids = array_values(array_unique($payload['selection']['ids']));
        $invoices = Invoice::query()->whereKey($ids)->get();
        $processed = 0;

        foreach ($invoices as $invoice) {
            $hasPaymentHistory = $invoice->payments()->exists();
            $eligible = ! $hasPaymentHistory || in_array($invoice->status, ['cancelled', 'void'], true);

            if (! $eligible) {
                continue;
            }

            $wasProcessed = DB::transaction(function () use ($invoice): bool {
                $this->deleteWhenEligible($invoice);

                return true;
            });
            if ($wasProcessed) {
                $processed++;
            }
        }

        return [
            'action' => $action,
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function recalculateFromStoredItems(Invoice $invoice): Invoice
    {
        return DB::transaction(function () use ($invoice): Invoice {
            $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);
            $items = $invoice->items()->get();
            $subtotal = round($items->sum(
                fn (InvoiceItem $item): float => (float) $item->quantity * (float) $item->unit_price
            ), 2);
            $lineDiscount = round((float) $items->sum('discount'), 2);
            $lineTax = round((float) $items->sum('tax'), 2);
            $lineTotal = round((float) $items->sum('total'), 2);
            $extraDiscount = $invoice->discount_type === 'percentage'
                ? round($lineTotal * min(max(0, (float) $invoice->discount_value), 100) / 100, 2)
                : round(min(max(0, (float) $invoice->discount_value), $lineTotal), 2);
            $afterDiscount = max(0, $lineTotal - $extraDiscount);
            $extraTax = $invoice->tax_type === 'percentage'
                ? round($afterDiscount * max(0, (float) $invoice->tax_value) / 100, 2)
                : round(max(0, (float) $invoice->tax_value), 2);
            $total = max(0, round(
                $afterDiscount + $extraTax + (float) $invoice->additional_charge + (float) $invoice->round_off,
                2,
            ));

            $invoice->forceFill([
                'subtotal' => $subtotal,
                'discount' => round($lineDiscount + $extraDiscount, 2),
                'tax' => round($lineTax + $extraTax, 2),
                'service_fee' => round((float) $items->sum('service_fee'), 2),
                'total' => $total,
                'due_amount' => max(0, round($total - (float) $invoice->paid_amount, 2)),
            ])->save();

            return $this->syncPaymentTotals($invoice);
        });
    }

    public function cancel(Invoice $invoice, ?string $status = 'cancelled'): Invoice
    {
        if (! in_array($status, ['cancelled', 'void'], true)) {
            $status = 'cancelled';
        }

        return DB::transaction(function () use ($invoice, $status): Invoice {
            $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);

            if (in_array($invoice->status, ['cancelled', 'void'], true)) {
                return $invoice;
            }


            if ($invoice->status === 'draft') {
                throw ValidationException::withMessages([
                    'status' => 'A draft invoice should be deleted instead of cancelled.',
                ]);
            }

            $completedTotals = $invoice->payments()
                ->where('status', 'completed')
                ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE 0 END), 0) as credit_amount")
                ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount ELSE 0 END), 0) as debit_amount")
                ->first();
            $netApplied = max(
                0,
                round((float) $completedTotals->credit_amount - (float) $completedTotals->debit_amount, 2)
            );

            if ($netApplied > 0) {
                throw ValidationException::withMessages([
                    'status' => 'An invoice with an unrefunded payment balance cannot be cancelled.',
                ]);
            }

            $invoice->forceFill([
                'status' => $status,
                'due_amount' => 0,
            ])->save();

            return $invoice->refresh();
        });
    }

    public function attachPayment(PaymentTransaction $payment): void
    {
        if ($payment->invoice_id) {
            $this->syncPaymentTotals($payment->invoice);

            return;
        }

        $invoice = Invoice::query()
            ->where('source_type', $payment->source_type)
            ->where('source_id', $payment->source_id)
            ->whereNotIn('status', ['cancelled', 'void'])
            ->latest('issue_date')
            ->latest()
            ->first();

        if (! $invoice) {
            return;
        }

        $payment->forceFill(['invoice_id' => $invoice->id])->save();
        $this->syncPaymentTotals($invoice);
    }

    public function nextInvoiceNo(): string
    {
        return UniqueIdGenerator::generate(
            table: 'invoices',
            column: 'invoice_no',
            prefix: $this->financeSettings->prefix('invoice'),
            length: 5,
            strategy: UniqueIdGenerator::DATE_SEQUENCE,
            dateFormat: 'Y',
            key: 'invoices.invoice_no',
        );
    }

    public function formDefaults(): array
    {
        return $this->financeSettings->invoiceDefaults();
    }

    private function defaultDueDate(): string
    {
        return now()->addDays($this->financeSettings->invoiceDefaults()['due_days'])->toDateString();
    }

    private function paymentStatus(float $total, float $paid, ?string $dueDate): string
    {
        if ($paid >= $total && $total > 0) {
            return 'paid';
        }

        if ($paid > 0) {
            return 'partial';
        }

        if ($dueDate && $dueDate < now(business_timezone())->toDateString()) {
            return 'overdue';
        }

        return 'unpaid';
    }

}
