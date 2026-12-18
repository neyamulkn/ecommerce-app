<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\PaymentTransaction;
use App\Models\SettingOption;
use App\Models\Supplier;
use App\Support\UniqueIdGenerator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SupplierService
{
    public const TYPE_GROUP = 'supplier_types';

    public const TYPE_MODULE = 'global';

    public function __construct(
        private readonly SettingOptionService $settingOptions,
        private readonly CurrencyService $currencies,
        private readonly FinanceSettingsService $financeSettings,
    ) {}

    public function typeOptions(bool $activeOnly = false): array
    {
        return $this->settingOptions
            ->group(self::TYPE_MODULE, self::TYPE_GROUP, $activeOnly)
            ->values()
            ->all();
    }

    public function createType(array $data, ?int $userId): SettingOption
    {
        return $this->settingOptions->create(self::TYPE_MODULE, self::TYPE_GROUP, $data, $userId);
    }

    public function updateType(SettingOption $type, array $data, ?int $userId): SettingOption
    {
        $this->ensureSupplierType($type);

        return $this->settingOptions->update($type, $data, $userId);
    }

    public function deleteType(SettingOption $type): void
    {
        $this->ensureSupplierType($type);

        if (Supplier::query()->where('type', $type->key)->exists()) {
            throw ValidationException::withMessages([
                'type' => 'This supplier type is already assigned. Deactivate it instead of deleting.',
            ]);
        }

        $type->delete();
    }

    public function details(Supplier $supplier, array $filters): array
    {
        $perPage = (int) ($filters['per_page'] ?? 10);
        $section = $filters['section'] ?? 'all';
        $includeProfile = $section === 'all';
        $includeExpenses = in_array($section, ['all', 'expenses'], true);
        $includePayments = in_array($section, ['all', 'payments'], true);

        $expenses = $includeExpenses ? $supplier->expenses()
            ->with('creator:id,name')
            ->latest('expense_date')
            ->latest('id')
            ->paginate($perPage, ['*'], 'expense_page', (int) ($filters['expense_page'] ?? 1)) : null;

        $payments = $includePayments ? PaymentTransaction::query()
            ->with([
                'expense:id,expense_no,supplier_id',
                'receiver:id,name',
                'attachments',
            ])
            ->where('type', 'expense_payment')
            ->whereHas('expense', fn ($query) => $query->where('supplier_id', $supplier->id))
            ->latest('paid_at')
            ->latest('id')
            ->paginate($perPage, ['*'], 'payment_page', (int) ($filters['payment_page'] ?? 1)) : null;

        $balances = $includeProfile ? $supplier->expenses()
            ->where('status', 'approved')
            ->selectRaw('currency, COUNT(*) as expense_count')
            ->selectRaw('SUM(total_amount) as total_amount')
            ->selectRaw('SUM(paid_amount) as paid_amount')
            ->selectRaw('SUM(due_amount) as due_amount')
            ->selectRaw('SUM(CASE WHEN due_amount > 0 AND due_date < ? THEN due_amount ELSE 0 END) as overdue_amount', [now(business_timezone())->toDateString()])
            ->groupBy('currency')
            ->orderBy('currency')
            ->get()
            ->map(fn ($row): array => [
                'currency' => $row->currency,
                'expense_count' => (int) $row->expense_count,
                'total_amount' => (float) $row->total_amount,
                'paid_amount' => (float) $row->paid_amount,
                'due_amount' => (float) $row->due_amount,
                'overdue_amount' => (float) $row->overdue_amount,
            ])
            ->all() : null;

        return [
            'supplier' => $includeProfile ? $supplier->loadCount('expenses') : null,
            'balances' => $balances,
            'expenses' => $expenses,
            'payments' => $payments,
        ];
    }

    public function list(array $filters): LengthAwarePaginator
    {
        return Supplier::query()
            ->withCount('expenses')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('supplier_no', 'like', "%{$search}%")
                        ->orWhere('name', 'like', "%{$search}%")
                        ->orWhere('contact_person', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->when($filters['type'] ?? null, fn ($query, string $type) => $query->where('type', $type))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->orderBy('name')
            ->paginate((int) ($filters['per_page'] ?? 20));
    }

    public function options(): array
    {
        $typeNames = SettingOption::query()
            ->where('module', self::TYPE_MODULE)
            ->where('group', self::TYPE_GROUP)
            ->pluck('name', 'key');

        return Supplier::query()
            ->active()
            ->orderBy('name')
            ->get(['id', 'supplier_no', 'name', 'type', 'currency', 'payment_terms_days'])
            ->map(fn (Supplier $supplier): array => [
                'value' => (string) $supplier->id,
                'label' => $supplier->name,
                'description' => $supplier->supplier_no.' · '.$typeNames->get($supplier->type),
                'supplier' => $supplier->toArray(),
            ])
            ->all();
    }

    public function create(array $data, ?int $userId): Supplier
    {
        return DB::transaction(fn () => Supplier::query()->create([
            ...$data,
            'currency' => $this->currencies->defaultCode(),
            'supplier_no' => UniqueIdGenerator::generate(
                'suppliers',
                'supplier_no',
                $this->financeSettings->prefix('supplier'),
                5,
                UniqueIdGenerator::SEQUENCE,
                module: 'finance',
                key: 'suppliers.supplier_no',
            ),
            'status' => $data['status'] ?? Supplier::STATUS_ACTIVE,
            'created_by' => $userId,
        ]));
    }

    public function update(Supplier $supplier, array $data): Supplier
    {
        $supplier->update([
            ...$data,
            'currency' => $this->currencies->resolveCode($supplier->currency),
        ]);

        return $supplier->refresh();
    }

    public function delete(Supplier $supplier): void
    {
        if ($supplier->expenses()->exists()) {
            throw ValidationException::withMessages([
                'supplier' => 'A supplier used by expenses cannot be deleted. Mark it inactive instead.',
            ]);
        }

        $supplier->delete();
    }

    public function bulkAction(array $payload): array
    {
        $action = $payload['action'];
        $ids = array_values(array_unique($payload['selection']['ids']));
        $processed = DB::transaction(function () use ($action, $ids, $payload): int {
            $suppliers = Supplier::query()->whereKey($ids)->withCount('expenses')->lockForUpdate()->get();

            if ($action === 'change_status') {
                $eligibleIds = $suppliers
                    ->where('status', '!=', $payload['values']['status'])
                    ->modelKeys();
                Supplier::query()->whereKey($eligibleIds)->update([
                    'status' => $payload['values']['status'],
                    'updated_at' => now(),
                ]);

                return count($eligibleIds);
            }

            return $suppliers
                ->filter(fn (Supplier $supplier) => (int) $supplier->expenses_count === 0)
                ->each(fn (Supplier $supplier) => $this->delete($supplier))
                ->count();
        });

        return [
            'action' => $action,
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function payables(array $filters): LengthAwarePaginator
    {
        return Expense::query()
            ->with('supplier:id,supplier_no,name,type')
            ->where('status', 'approved')
            ->whereNotNull('supplier_id')
            ->where('currency', $filters['currency'])
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('expense_no', 'like', "%{$search}%")
                        ->orWhere('reference_no', 'like', "%{$search}%")
                        ->orWhereHas('supplier', fn ($query) => $query->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($filters['supplier_id'] ?? null, fn ($query, int $supplierId) => $query->where('supplier_id', $supplierId))
            ->when($filters['status'] ?? null, function ($query, string $status): void {
                if ($status === 'overdue') {
                    $query->where('due_amount', '>', 0)->whereDate('due_date', '<', now(business_timezone())->toDateString());

                    return;
                }

                $query->where('payment_status', $status);
            })
            ->when($filters['date_from'] ?? null, fn ($query, string $date) => $query->whereDate('expense_date', '>=', $date))
            ->when($filters['date_to'] ?? null, fn ($query, string $date) => $query->whereDate('expense_date', '<=', $date))
            ->orderByRaw('CASE WHEN due_amount > 0 AND due_date < ? THEN 0 ELSE 1 END', [now(business_timezone())->toDateString()])
            ->orderBy('due_date')
            ->latest('expense_date')
            ->paginate((int) ($filters['per_page'] ?? 20));
    }

    public function payableStats(string $currency): array
    {
        $today = now(business_timezone())->toDateString();
        $summary = Expense::query()
            ->where('status', 'approved')
            ->whereNotNull('supplier_id')
            ->where('currency', $currency)
            ->selectRaw('COALESCE(SUM(due_amount), 0) as total_payable')
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN due_amount > 0 AND due_date < ? THEN due_amount ELSE 0 END), 0) as overdue_payable',
                [$today],
            )
            ->selectRaw('SUM(CASE WHEN due_amount > 0 THEN 1 ELSE 0 END) as open_count')
            ->first();

        return [
            'currency' => $currency,
            'total_payable' => (float) $summary->total_payable,
            'overdue_payable' => (float) $summary->overdue_payable,
            'paid_this_month' => (float) DB::table('payment_transactions')
                ->join('expenses', 'expenses.id', '=', 'payment_transactions.expense_id')
                ->where('payment_transactions.type', 'expense_payment')
                ->where('payment_transactions.status', 'completed')
                ->where('payment_transactions.currency', $currency)
                ->where('expenses.status', 'approved')
                ->whereNotNull('expenses.supplier_id')
                ->whereBetween('payment_transactions.paid_at', [now(business_timezone())->startOfMonth()->utc(), now(business_timezone())->endOfMonth()->utc()])
                ->sum('payment_transactions.amount'),
            'open_count' => (int) $summary->open_count,
        ];
    }

    private function ensureSupplierType(SettingOption $type): void
    {
        if ($type->module !== self::TYPE_MODULE || $type->group !== self::TYPE_GROUP) {
            abort(404);
        }
    }
}
