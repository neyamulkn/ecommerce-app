<?php

namespace App\Services\Expense;

use App\Models\Customer;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\Supplier;
use App\Services\ActivityTimelineService;
use App\Services\AttachmentRegistryService;
use App\Services\CurrencyService;
use App\Services\FinanceSettingsService;
use App\Services\Invoice\InvoiceTotalsCalculator;
use App\Services\Modules\ModuleOptionService;
use App\Support\ModuleStatus;
use App\Support\UniqueIdGenerator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class ExpenseManager
{
    private bool $onBehalfOfSystem = false;

    public function __construct(
        private readonly InvoiceTotalsCalculator $totalsCalculator,
        private readonly ActivityTimelineService $timeline,
        private readonly CurrencyService $currencies,
        private readonly FinanceSettingsService $financeSettings,
        private readonly AttachmentRegistryService $attachments,
        private readonly ModuleOptionService $moduleOptions,
        private readonly ExpenseBillingService $billing,
    ) {}

    /** An expense the system records itself: what the signed-in person (say, a partner) may see does not matter. */
    public function createForSystem(array $data, ?int $userId): Expense
    {
        $this->onBehalfOfSystem = true;

        try {
            return $this->create($data, [], null, $userId);
        } finally {
            $this->onBehalfOfSystem = false;
        }
    }

    public function create(array $data, array $attachments, ?UploadedFile $paymentAttachment, ?int $userId): Expense
    {
        return DB::transaction(function () use ($data, $attachments, $paymentAttachment, $userId): Expense {
            $data = $this->applyCustomerChargeSetting($data);
            [$supplier, $source] = $this->validateSource($data);
            [$totals, $items] = $this->totalsAndItems($data, $userId);
            $status = $data['action'] === 'approve' || ! empty($data['pay_now']) ? 'approved' : 'draft';
            // A cost for an order or invoice is in that record's currency, so its profit adds up.
            $currency = $this->currencies->resolveCode(data_get($source, 'currency'));

            $expense = Expense::query()->create([
                ...$this->expenseAttributes($data, $totals, $supplier, $source, $currency),
                'expense_no' => $this->nextExpenseNo(),
                'paid_amount' => 0,
                'due_amount' => $totals['total'],
                'payment_status' => 'unpaid',
                'status' => $status,
                'approved_by' => $status === 'approved' ? $userId : null,
                'approved_at' => $status === 'approved' ? now() : null,
                'created_by' => $userId,
            ]);

            $this->replaceItems($expense, $items);
            $this->storeAttachments($expense, $attachments, $userId, 'expenses/'.$expense->id);

            if (! empty($data['pay_now'])) {
                $this->recordPayment($expense, $data['payment'], $paymentAttachment, $userId);
            }

            $this->recordActivity($expense, 'expense.created', 'Expense created', $userId);
            $this->billing->createAutomatically($expense, $userId);

            return $expense->refresh();
        });
    }

    public function findPossibleDuplicate(array $data): ?Expense
    {
        $reference = trim((string) ($data['reference_no'] ?? ''));
        $expenseDate = $data['expense_date'];
        $totalAmount = round((float) $data['total_amount'], 2);
        $source = $this->resolveSource($data);

        return Expense::query()
            ->with('supplier:id,supplier_no,name,type')
            ->whereNotIn('status', ['cancelled', 'void'])
            ->when($data['exclude_id'] ?? null, fn ($query, int $id) => $query->where('id', '<>', $id))
            ->when($source, fn ($query, Model $source) => $query
                ->where('source_type', $source->getMorphClass())
                ->where('source_id', $source->getKey()))
            ->when(
                $data['supplier_id'] ?? null,
                fn ($query, int $supplierId) => $query->where('supplier_id', $supplierId),
                fn ($query) => $query->whereNull('supplier_id')
                    ->whereRaw('LOWER(TRIM(paid_to)) = ?', [mb_strtolower(trim((string) ($data['paid_to'] ?? '')))]),
            )
            ->where(function ($query) use ($expenseDate, $reference, $totalAmount): void {
                if ($reference !== '') {
                    $query->whereRaw('LOWER(TRIM(reference_no)) = ?', [mb_strtolower($reference)])
                        ->orWhere(function ($query) use ($expenseDate, $totalAmount): void {
                            $query->whereDate('expense_date', $expenseDate)
                                ->whereBetween('total_amount', [$totalAmount - 0.009, $totalAmount + 0.009]);
                        });

                    return;
                }

                $query->whereDate('expense_date', $expenseDate)
                    ->whereBetween('total_amount', [$totalAmount - 0.009, $totalAmount + 0.009]);
            })
            ->latest('id')
            ->first();
    }

    public function sourceContext(array $data): array
    {
        $source = $this->resolveSource($data);

        return [
            'customer_id' => $source instanceof Customer ? $source->getKey() : $source?->getAttribute('customer_id'),
            // The expense is saved in the linked record's currency (see create), so the form shows that one.
            'currency' => $this->currencies->resolveCode(data_get($source, 'currency')),
        ];
    }

    private function ensureNotBilled(Expense $expense): void
    {
        if ($expense->billedItem()->whereHas('invoice', fn ($q) => $q->whereNotIn('status', ['cancelled', 'void']))->exists()) {
            throw ValidationException::withMessages(['status' => 'Remove this charge from its draft invoice or cancel the linked invoice first.']);
        }
    }

    private function applyCustomerChargeSetting(array $data, ?Expense $expense = null): array
    {
        if ($this->financeSettings->expenseDefaults()['enable_customer_charges']) {
            return $data;
        }

        if ($expense?->is_billable) {
            return [...$data, 'is_billable' => true, 'charge_amount' => $expense->charge_amount];
        }

        if (filter_var($data['is_billable'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            throw ValidationException::withMessages(['is_billable' => 'Customer charges are disabled in Finance Settings.']);
        }

        return $data;
    }

    public function update(Expense $expense, array $data, array $attachments, ?UploadedFile $paymentAttachment, ?int $userId): Expense
    {
        return DB::transaction(function () use ($expense, $data, $attachments, $paymentAttachment, $userId): Expense {
            $expense = Expense::query()->lockForUpdate()->findOrFail($expense->id);
            if (in_array($expense->status, ['cancelled', 'void'], true)) {
                throw ValidationException::withMessages(['status' => 'Cancelled expenses cannot be edited.']);
            }

            $data = $this->applyCustomerChargeSetting($data, $expense);

            [$supplier, $source] = $this->validateSource($data);
            [$totals, $items] = $this->totalsAndItems($data, $userId);
            $paidAmount = (float) $expense->payments()->where('status', 'completed')->sum('amount');
            if ($paidAmount > $totals['total'] + 0.009) {
                throw ValidationException::withMessages(['items' => 'The expense total cannot be less than the paid amount. Cancel the excess payment first.']);
            }
            $this->billing->validateExpenseUpdate($expense, $data, $source);
            $status = $expense->status === 'approved' || $data['action'] === 'approve' || ! empty($data['pay_now']) ? 'approved' : 'draft';
            $expense->forceFill([
                ...$this->expenseAttributes(
                    $data,
                    $totals,
                    $supplier,
                    $source,
                    $this->currencies->resolveCode($expense->currency),
                ),
                'paid_amount' => $paidAmount,
                'due_amount' => max(0, round($totals['total'] - $paidAmount, 2)),
                'status' => $status,
                'approved_by' => $status === 'approved' ? ($expense->approved_by ?? $userId) : null,
                'approved_at' => $status === 'approved' ? ($expense->approved_at ?? now()) : null,
            ])->save();

            $this->syncPaymentTotals($expense);
            $this->replaceItems($expense, $items);
            $this->storeAttachments($expense, $attachments, $userId, 'expenses/'.$expense->id);
            if (! empty($data['pay_now'])) {
                $this->recordPayment($expense, $data['payment'], $paymentAttachment, $userId);
            }
            $this->recordActivity($expense, 'expense.updated', 'Expense updated', $userId);
            $this->billing->createAutomatically($expense, $userId);

            return $expense->refresh();
        });
    }

    public function approve(Expense $expense, ?int $userId): Expense
    {
        return DB::transaction(function () use ($expense, $userId): Expense {
            $expense = Expense::query()->lockForUpdate()->findOrFail($expense->id);
            if ($expense->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Only draft expenses can be approved.']);
            }
            $expense->forceFill(['status' => 'approved', 'approved_by' => $userId, 'approved_at' => now()])->save();
            $this->recordActivity($expense, 'expense.approved', 'Expense approved', $userId);
            $this->billing->createAutomatically($expense, $userId);

            return $expense->refresh();
        });
    }

    public function cancel(Expense $expense, ?int $userId, ?string $reason = null): Expense
    {
        return DB::transaction(function () use ($expense, $userId, $reason): Expense {
            $expense = Expense::query()->lockForUpdate()->findOrFail($expense->id);
            $this->ensureNotBilled($expense);

            if (in_array($expense->status, ['cancelled', 'void'], true)) {
                return $expense;
            }

            $hasPaymentHistory = $expense->payments()->exists();
            if (! $hasPaymentHistory) {
                throw ValidationException::withMessages([
                    'status' => 'An expense without payment history should be deleted instead of cancelled.',
                ]);
            }

            $payments = $expense->payments()
                ->where('status', 'completed')
                ->where('type', 'expense_payment')
                ->lockForUpdate()
                ->get();

            foreach ($payments as $payment) {
                $this->voidPayment(
                    $payment,
                    'Expense '.$expense->expense_no.' cancelled'.($reason ? ': '.trim($reason) : ''),
                    $userId,
                );
            }

            $expense->forceFill(['status' => 'cancelled', 'due_amount' => 0])->save();
            $this->recordActivity($expense, 'expense.cancelled', 'Expense cancelled', $userId, [
                'reason' => $reason ? trim($reason) : null,
            ]);

            return $expense->refresh();
        });
    }

    public function deleteWhenEligible(Expense $expense): void
    {
        DB::transaction(function () use ($expense): void {
            $expense = Expense::query()->lockForUpdate()->findOrFail($expense->id);
            $this->ensureNotBilled($expense);
            $hasPaymentHistory = $expense->payments()->exists();

            if ($hasPaymentHistory && ! in_array($expense->status, ['cancelled', 'void'], true)) {
                throw ValidationException::withMessages([
                    'status' => 'An expense with payment history must be cancelled before it can be deleted.',
                ]);
            }

            $expense->delete();
        });
    }

    public function bulkAction(array $payload, ?int $userId = null): array
    {
        $action = $payload['action'];
        $ids = array_values(array_unique($payload['selection']['ids']));
        $expenses = Expense::query()
            ->whereKey($ids)
            ->withCount([
                'payments',
                'payments as completed_payments_count' => fn ($query) => $query->where('status', 'completed'),
            ])
            ->get();
        $processed = 0;

        foreach ($expenses as $expense) {
            $eligible = match ($action) {
                'approve' => $expense->status === 'draft',
                'cancel' => ! in_array($expense->status, ['cancelled', 'void'], true)
                    && (int) $expense->payments_count > 0,
                'delete' => (int) $expense->payments_count === 0
                    || in_array($expense->status, ['cancelled', 'void'], true),
                default => false,
            };

            if (! $eligible) {
                continue;
            }

            try {
                match ($action) {
                    'approve' => $this->approve($expense, $userId),
                    'cancel' => $this->cancel($expense, $userId, $payload['values']['reason']),
                    'delete' => $this->deleteWhenEligible($expense),
                };
                $processed++;
            } catch (ValidationException) {
                // The record changed after it was selected; leave it untouched.
            }
        }

        return [
            'action' => $action,
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function voidPayment(PaymentTransaction $payment, ?string $reason, ?int $userId): PaymentTransaction
    {
        return DB::transaction(function () use ($payment, $reason, $userId): PaymentTransaction {
            $payment = PaymentTransaction::query()->lockForUpdate()->findOrFail($payment->id);
            if (! $payment->expense_id || $payment->type !== 'expense_payment' || $payment->status !== 'completed') {
                throw ValidationException::withMessages(['payment' => 'Only a completed expense payment can be cancelled here.']);
            }

            if (data_get($payment->meta, 'source_locked')) {
                throw ValidationException::withMessages([
                    'payment' => 'This payment is controlled by its source workflow and cannot be cancelled here.',
                ]);
            }

            if (data_get($payment->meta, 'agent_id') && ! ModuleStatus::enabled('agent-management')) {
                throw ValidationException::withMessages([
                    'payment' => 'Enable Agent Management before cancelling an Agent commission payout.',
                ]);
            }

            $payment->forceFill(['status' => 'cancelled', 'meta' => array_merge($payment->meta ?? [], ['void_reason' => $reason, 'voided_at' => now()->toISOString(), 'voided_by' => $userId])])->save();
            $expense = Expense::query()->lockForUpdate()->findOrFail($payment->expense_id);
            $this->syncPaymentTotals($expense);
            Event::dispatch('finance.expense-payment.voided', [$payment, $expense, $userId]);
            $this->recordActivity($expense, 'expense.payment_voided', 'Expense payment cancelled', $userId, ['payment_id' => $payment->id, 'reason' => $reason]);

            return $payment->refresh();
        });
    }

    public function recordPayment(Expense $expense, array $data, ?UploadedFile $attachment, ?int $userId): PaymentTransaction
    {
        $expense = Expense::query()->lockForUpdate()->findOrFail($expense->id);
        if ($expense->status !== 'approved') {
            throw ValidationException::withMessages(['status' => 'Approve the expense before recording payment.']);
        }
        $amount = round((float) ($data['amount'] ?? 0), 2);
        if ($amount <= 0 || $amount > (float) $expense->due_amount) {
            throw ValidationException::withMessages(['amount' => 'Payment amount must be greater than zero and cannot exceed the remaining due.']);
        }

        $payment = $expense->payments()->create([
            'customer_id' => $expense->customer_id,
            'source_type' => $expense->source_type, 'source_id' => $expense->source_id,
            'module_key' => $expense->module_key,
            'type' => 'expense_payment', 'direction' => 'debit', 'amount' => $amount,
            'currency' => $this->currencies->resolveCode($expense->currency),
            'method' => $data['method'], 'method_info' => $data['method_info'] ?? data_get($data, 'meta.payment_details.method_info'),
            'status' => 'completed', 'reference_no' => $data['reference_no'] ?? null, 'paid_at' => $data['date'],
            'received_by' => $userId, 'note' => $data['note'] ?? null,
            'meta' => $data['meta'] ?? [],
        ]);

        if ($attachment) {
            $this->storeAttachments($payment, [$attachment], $userId, 'expense-payments/'.$payment->id);
        }
        $this->syncPaymentTotals($expense);
        $this->recordActivity($expense, 'expense.payment_recorded', 'Expense payment recorded', $userId, ['payment_id' => $payment->id, 'amount' => $amount]);

        return $payment;
    }

    public function syncPaymentTotals(Expense $expense): Expense
    {
        $paid = (float) $expense->payments()->where('status', 'completed')->where('type', 'expense_payment')->sum('amount');
        $total = (float) $expense->total_amount;
        $due = in_array($expense->status, ['cancelled', 'void'], true)
            ? 0
            : max(0, round($total - $paid, 2));
        $status = $paid <= 0 ? 'unpaid' : ($paid < $total ? 'partially_paid' : 'paid');
        $expense->forceFill(['paid_amount' => $paid, 'due_amount' => $due, 'payment_status' => $status])->save();

        return $expense->refresh();
    }

    private function totalsAndItems(array $data, ?int $userId = null): array
    {
        foreach ($data['items'] as $index => &$item) {
            if (empty($item['category_id'])) {
                $item['category_id'] = $this->customCategory(
                    trim((string) ($item['custom_category_name'] ?? '')),
                    $data['module_key'] ?? 'general',
                    $index,
                    $userId,
                )->id;
            }
        }
        unset($item);

        $categories = ExpenseCategory::withTrashed()->whereIn('id', collect($data['items'])->pluck('category_id')->unique())->get()->keyBy('id');
        $items = collect(array_values($data['items']))->map(function (array $item, int $index) use ($categories, $data): array {
            $category = $categories->get((int) $item['category_id']);
            if (! $category || ! $category->is_active || $category->trashed()) {
                throw ValidationException::withMessages(["items.{$index}.category_id" => 'The selected expense category is unavailable.']);
            }
            $modules = $category->applicable_modules ?? [];
            if ($modules && ! in_array($data['module_key'] ?? 'general', $modules, true)) {
                throw ValidationException::withMessages(["items.{$index}.category_id" => 'This category is not available for the selected module.']);
            }
            if ($category->requires_source && empty($data['source_id'])) {
                throw ValidationException::withMessages(["items.{$index}.category_id" => 'This expense category requires a related record.']);
            }
            $itemName = trim((string) ($item['item_name'] ?? ''));
            if (! $category->is_other) {
                $itemName = $category->name;
            }
            if ($itemName === '') {
                throw ValidationException::withMessages(["items.{$index}.item_name" => 'Enter a custom expense name.']);
            }

            return [...$item, 'item_name' => $itemName, 'sort_order' => $index];
        })->all();

        $totals = $this->totalsCalculator->calculate($items, $data['discount_type'], (float) $data['discount_value'], $data['tax_type'], (float) $data['tax_value'], (float) ($data['additional_charge'] ?? 0), (float) ($data['round_off'] ?? 0));

        return [$totals, $items];
    }

    private function customCategory(string $name, string $module, int $index, ?int $userId): ExpenseCategory
    {
        if ($name === '') {
            throw ValidationException::withMessages(["items.{$index}.item_name" => 'Enter a custom expense name.']);
        }

        $category = ExpenseCategory::query()
            ->where('is_other', false)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
            ->where(fn ($query) => $query->whereNull('applicable_modules')
                ->orWhereJsonLength('applicable_modules', 0)
                ->orWhereJsonContains('applicable_modules', $module))
            ->orderBy('id')
            ->first();

        if ($category) {
            return $category;
        }

        $slug = substr(Str::slug($name) ?: 'expense', 0, 180).'-'.substr(hash('sha256', $module.'|'.mb_strtolower($name)), 0, 12);

        return ExpenseCategory::withTrashed()->firstOrCreate(
            ['slug' => $slug],
            [
                'name' => $name,
                'applicable_modules' => [$module],
                'requires_source' => false,
                'is_quick' => false,
                'is_other' => false,
                'is_active' => true,
                'created_by' => $userId,
            ],
        );
    }

    private function expenseAttributes(
        array $data,
        array $totals,
        ?Supplier $supplier,
        ?Model $source,
        string $currency,
    ): array {
        $customerId = $source instanceof Customer ? $source->getKey() : $source?->getAttribute('customer_id');
        $billable = filter_var($data['is_billable'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $charge = $billable ? round((float) ($data['charge_amount'] ?? $totals['total']), 2) : null;
        if ($billable && (! $customerId || $charge <= 0)) {
            throw ValidationException::withMessages(['is_billable' => 'A customer and a positive charge amount are required.']);
        }

        return [
            'module_key' => ($data['module_key'] ?? null) ?: null,
            'source_type' => $source?->getMorphClass(),
            'source_id' => $source?->id,
            'customer_id' => $customerId,
            'is_billable' => $billable, 'charge_amount' => $charge,
            'supplier_id' => $data['supplier_id'] ?? null,
            'supplier_name' => $supplier?->name ?? ($data['supplier_name'] ?? null),
            'paid_to' => $data['paid_to'] ?? null, 'reference_no' => $data['reference_no'] ?? null,
            'expense_date' => $data['expense_date'], 'due_date' => $data['due_date'] ?? null,
            'currency' => $currency,
            'subtotal' => $totals['subtotal'], 'discount_type' => $data['discount_type'], 'discount_value' => $data['discount_value'],
            'discount_amount' => $totals['discount_amount'], 'tax_type' => $data['tax_type'], 'tax_value' => $data['tax_value'],
            'tax_amount' => $totals['tax_amount'], 'additional_charge' => $data['additional_charge'] ?? 0,
            'round_off' => $data['round_off'] ?? 0, 'total_amount' => $totals['total'], 'internal_note' => $data['internal_note'] ?? null,
        ];
    }

    /** @return array{Supplier|null, Model|null} */
    private function validateSource(array $data): array
    {
        $supplier = null;
        if (! empty($data['supplier_id'])) {
            $supplier = Supplier::query()->active()->find($data['supplier_id'], ['id', 'name']);
            if (! $supplier) {
                throw ValidationException::withMessages(['supplier_id' => 'The selected supplier is unavailable.']);
            }
        }

        $source = $this->resolveSource($data);
        $sourceModuleKey = data_get($source, 'module_key');
        if ($source && ! ($source instanceof Invoice) && filled($sourceModuleKey) && ! empty($data['module_key']) && $sourceModuleKey !== $data['module_key']) {
            throw ValidationException::withMessages(['source_id' => 'The selected record does not belong to this module.']);
        }

        return [$supplier, $source];
    }

    private function resolveSource(array $data): ?Model
    {
        if (empty($data['source_id'])) {
            if (! empty($data['source_type']) && $data['source_type'] !== 'general') {
                throw ValidationException::withMessages(['source_id' => 'Select a related record for this expense.']);
            }

            return null;
        }

        $sourceType = (string) ($data['source_type'] ?? '');
        $viewer = $this->onBehalfOfSystem ? null : auth()->user();
        $source = $this->moduleOptions->findRelatedRecord($sourceType, $data['source_id'], $viewer);

        if (! $source) {
            throw ValidationException::withMessages([
                'source_id' => 'The selected related record is unavailable.',
            ]);
        }

        if (! ($source instanceof Customer) && ! ($source instanceof Invoice) && ! ($source instanceof EcommerceOrder)
            && ! $this->moduleOptions->recordSources()->contains(fn (array $option): bool => $option['value'] === $sourceType && $option['is_financial_source'])) {
            throw ValidationException::withMessages(['source_type' => 'This record cannot be used as an expense source.']);
        }
        if ($viewer && $source instanceof EcommerceOrder && ! $viewer->hasPermission('ecommerce-orders')) {
            throw ValidationException::withMessages(['source_id' => 'The selected related record is unavailable.']);
        }

        return $source;
    }

    private function replaceItems(Expense $expense, array $items): void
    {
        $expense->items()->delete();
        $now = now();
        $expense->items()->insert(array_map(fn (array $item) => [
            'expense_id' => $expense->id, 'category_id' => $item['category_id'], 'item_name' => $item['item_name'],
            'description' => $item['description'] ?? null, 'quantity' => $item['quantity'], 'unit_price' => $item['unit_price'],
            'total_amount' => round((float) $item['quantity'] * (float) $item['unit_price'], 2), 'sort_order' => $item['sort_order'],
            'created_at' => $now, 'updated_at' => $now,
        ], $items));
    }

    private function storeAttachments($attachable, array $files, ?int $userId, string $directory): void
    {
        $source = $attachable->source;
        $customerId = $attachable->customer_id ?? data_get($source, 'customer_id');

        foreach ($files as $file) {
            if (! $file instanceof UploadedFile) {
                continue;
            }
            $this->attachments->storeUploadedFile(
                source: $attachable,
                file: $file,
                directory: $directory,
                context: [
                    'customer_id' => $customerId,
                    'module_key' => $attachable->module_key,
                    'title' => $file->getClientOriginalName(),
                    'status' => 'available',
                    'uploaded_by' => $userId,
                ],
            );
        }
    }

    private function recordActivity(Expense $expense, string $event, string $title, ?int $userId, array $data = []): void
    {
        $this->timeline->record($event, $expense, moduleKey: $expense->module_key ?: 'finance', title: $title, userId: $userId, group: 'finance', data: $data);
    }

    private function nextExpenseNo(): string
    {
        return UniqueIdGenerator::generate('expenses', 'expense_no', $this->financeSettings->prefix('expense'), 5, UniqueIdGenerator::DATE_SEQUENCE, 'Y', 'finance', 'expenses.expense_no');
    }

    public function formDefaults(): array
    {
        return $this->financeSettings->expenseDefaults();
    }
}
