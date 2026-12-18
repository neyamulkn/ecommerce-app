<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\ExpenseItem;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\Supplier;
use App\Support\TimezoneDateTime;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;

class AccountsDashboardService
{
    public function __construct(
        private readonly ProfitLossReportService $profitLossReport,
        private readonly CurrencyService $currencies,
        private readonly InvoiceExpenseSummaryService $invoiceExpenseSummary,
    ) {}

    public function data(int $months, bool $refresh = false): array
    {
        $currency = $this->currencies->defaultCode();
        $cacheKey = "accounts-dashboard:v7:{$currency}:{$months}";

        if ($refresh) {
            Cache::forget($cacheKey);
        }

        return Cache::remember(
            $cacheKey,
            now()->addMinute(),
            fn (): array => $this->build($currency, $months),
        );
    }

    private function build(string $currency, int $months): array
    {
        $today = today(business_timezone());
        $monthStart = $today->copy()->startOfMonth();
        $monthEnd = $today->copy()->endOfMonth();
        $previousStart = $monthStart->copy()->subMonth();
        $previousEnd = $monthStart->copy()->subDay();
        $trendStart = $monthStart->copy()->subMonths($months - 1);

        $receivableQuery = $this->activeInvoices($currency)->where('due_amount', '>', 0);
        $payableQuery = Expense::query()
            ->where('currency', $currency)
            ->where('status', 'approved')
            ->where('due_amount', '>', 0);

        $currentCash = $this->cashTotals($currency, $monthStart, $monthEnd);
        $previousCash = $this->cashTotals($currency, $previousStart, $previousEnd);
        $todayCash = $this->dailyCashActivity($currency, $today);
        $currentProfit = $currentCash['income'] - $currentCash['expenses'] - $currentCash['refunds'];
        $previousProfit = $previousCash['income'] - $previousCash['expenses'] - $previousCash['refunds'];

        return [
            'currency' => $currency,
            'months' => $months,
            'generated_at' => now()->toISOString(),
            'summary' => [
                'income' => $this->metric($currentCash['income'], $previousCash['income']),
                'expenses' => $this->metric($currentCash['expenses'], $previousCash['expenses']),
                'profit' => [
                    ...$this->metric($currentProfit, $previousProfit),
                    'margin' => $currentCash['income'] > 0
                        ? round(($currentProfit / $currentCash['income']) * 100, 1)
                        : 0,
                ],
                'receivables' => [
                    'amount' => (float) (clone $receivableQuery)->sum('due_amount'),
                    'count' => (clone $receivableQuery)->count(),
                    'overdue_amount' => (float) (clone $receivableQuery)
                        ->whereDate('due_date', '<', $today)
                        ->sum('due_amount'),
                ],
                'payables' => [
                    'amount' => (float) (clone $payableQuery)->sum('due_amount'),
                    'count' => (clone $payableQuery)->count(),
                    'overdue_amount' => (float) (clone $payableQuery)
                        ->whereDate('due_date', '<', $today)
                        ->sum('due_amount'),
                ],
                'refunds' => $this->metric($currentCash['refunds'], $previousCash['refunds']),
            ],
            'monthly_trend' => $this->monthlyTrend($currency, $trendStart, $monthEnd),
            'today' => [
                ...$this->invoiceExpenseSummary->forPeriod($currency, $today, $today),
                'cash' => $todayCash,
            ],
            'income_sources' => array_slice(
                $this->profitLossReport->cashIncomeSources($currency, $monthStart, $monthEnd, $currentCash['income']),
                0,
                5,
            ),
            'payment_methods' => $this->paymentMethods($currency, $monthStart, $monthEnd),
            'due_soon' => $this->dueSoon($currency, $today),
            'top_customer_dues' => $this->topCustomerDues($currency),
            'top_supplier_dues' => $this->topSupplierDues($currency),
            'expense_categories' => $this->expenseCategories($currency, $monthStart, $monthEnd),
            'attention' => $this->attention($currency, $today, $monthStart, $monthEnd),
            'recent_transactions' => $this->recentTransactions($currency),
            'supplier_summary' => [
                'active' => Supplier::query()->active()->count(),
                'with_open_balance' => Expense::query()
                    ->where('currency', $currency)
                    ->where('status', 'approved')
                    ->where('due_amount', '>', 0)
                    ->whereNotNull('supplier_id')
                    ->distinct('supplier_id')
                    ->count('supplier_id'),
            ],
        ];
    }

    private function activeInvoices(string $currency): Builder
    {
        return Invoice::query()
            ->where('currency', $currency)
            ->whereNotIn('status', ['draft', 'cancelled', 'void']);
    }

    private function cashTotals(string $currency, Carbon $from, Carbon $to): array
    {
        $rows = PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('status', 'completed')
            ->whereBetween('paid_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()])
            ->selectRaw("COALESCE(SUM(CASE WHEN type IN ('payment', 'deposit') THEN amount ELSE 0 END), 0) as income")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'expense_payment' THEN amount ELSE 0 END), 0) as expenses")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END), 0) as refunds")
            ->first();

        return [
            'income' => (float) $rows->income,
            'expenses' => (float) $rows->expenses,
            'refunds' => (float) $rows->refunds,
        ];
    }

    private function dailyCashActivity(string $currency, Carbon $today): array
    {
        $row = PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('status', 'completed')
            ->whereBetween('paid_at', [$today->copy()->startOfDay()->utc(), $today->copy()->endOfDay()->utc()])
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0) as received")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount ELSE 0 END), 0) as advances")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'expense_payment' THEN amount ELSE 0 END), 0) as paid")
            ->selectRaw("COALESCE(SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END), 0) as refunded")
            ->first();

        return [
            'received' => (float) $row->received,
            'advances' => (float) $row->advances,
            'paid' => (float) $row->paid,
            'refunded' => (float) $row->refunded,
        ];
    }

    private function monthlyTrend(string $currency, Carbon $from, Carbon $to): array
    {
        $localPaidAt = TimezoneDateTime::localSql('paid_at', $from, $to);
        $paymentRows = PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('status', 'completed')
            ->whereBetween('paid_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()])
            ->selectRaw("DATE_FORMAT({$localPaidAt}, '%Y-%m') as period")
            ->selectRaw("SUM(CASE WHEN type IN ('payment', 'deposit') THEN amount ELSE 0 END) as income")
            ->selectRaw("SUM(CASE WHEN type = 'expense_payment' THEN amount ELSE 0 END) as expenses")
            ->selectRaw("SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END) as refunds")
            ->groupBy('period')
            ->get()
            ->keyBy('period');

        $rows = [];
        for ($month = $from->copy()->startOfMonth(); $month->lte($to); $month->addMonth()) {
            $period = $month->format('Y-m');
            $payments = $paymentRows->get($period);
            $income = (float) ($payments?->income ?? 0);
            $expenses = (float) ($payments?->expenses ?? 0);
            $refunds = (float) ($payments?->refunds ?? 0);
            $rows[] = [
                'period' => $period,
                'label' => $month->format('M Y'),
                'income' => $income,
                'expenses' => $expenses,
                'refunds' => $refunds,
                'profit' => $income - $expenses - $refunds,
            ];
        }

        return $rows;
    }

    private function paymentMethods(string $currency, Carbon $from, Carbon $to): array
    {
        return PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('status', 'completed')
            ->whereIn('type', ['payment', 'deposit'])
            ->whereBetween('paid_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()])
            ->selectRaw("COALESCE(NULLIF(method, ''), 'other') as method, COUNT(*) as count, SUM(amount) as amount")
            ->groupBy('method')
            ->orderByDesc('amount')
            ->get()
            ->map(fn ($row): array => [
                'method' => $row->method,
                'count' => (int) $row->count,
                'amount' => (float) $row->amount,
            ])
            ->all();
    }

    private function dueSoon(string $currency, Carbon $today): array
    {
        $until = $today->copy()->addDays(7);
        $invoiceQuery = $this->activeInvoices($currency)
            ->where('due_amount', '>', 0)
            ->whereBetween('due_date', [$today->toDateString(), $until->toDateString()]);
        $invoiceSummary = (clone $invoiceQuery)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(due_amount), 0) as amount')
            ->first();
        $invoices = $invoiceQuery
            ->orderBy('due_date')
            ->limit(5)
            ->get(['id', 'invoice_no', 'billing_name', 'due_date', 'due_amount'])
            ->map(fn (Invoice $invoice): array => [
                'id' => $invoice->id,
                'number' => $invoice->invoice_no,
                'party' => $invoice->billing_name,
                'due_date' => $invoice->due_date?->toDateString(),
                'amount' => (float) $invoice->due_amount,
            ])
            ->all();

        $expenseQuery = Expense::query()
            ->where('currency', $currency)
            ->where('status', 'approved')
            ->where('due_amount', '>', 0)
            ->whereBetween('due_date', [$today->toDateString(), $until->toDateString()]);
        $expenseSummary = (clone $expenseQuery)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(due_amount), 0) as amount')
            ->first();
        $expenses = $expenseQuery
            ->with('supplier:id,name')
            ->orderBy('due_date')
            ->limit(5)
            ->get(['id', 'expense_no', 'supplier_id', 'supplier_name', 'paid_to', 'due_date', 'due_amount'])
            ->map(fn (Expense $expense): array => [
                'id' => $expense->id,
                'number' => $expense->expense_no,
                'party' => $expense->supplier?->name ?? $expense->supplier_name ?? $expense->paid_to,
                'due_date' => $expense->due_date?->toDateString(),
                'amount' => (float) $expense->due_amount,
            ])
            ->all();

        return [
            'customer' => [
                'count' => (int) $invoiceSummary->count,
                'amount' => (float) $invoiceSummary->amount,
                'items' => $invoices,
            ],
            'supplier' => [
                'count' => (int) $expenseSummary->count,
                'amount' => (float) $expenseSummary->amount,
                'items' => $expenses,
            ],
        ];
    }

    private function topCustomerDues(string $currency): array
    {
        return $this->activeInvoices($currency)
            ->where('due_amount', '>', 0)
            ->selectRaw("COALESCE(CONCAT('customer:', customer_id), CONCAT('name:', billing_name)) as party_key")
            ->selectRaw('MAX(customer_id) as customer_id, MAX(billing_name) as name')
            ->selectRaw('COUNT(*) as invoice_count, SUM(due_amount) as amount')
            ->groupBy('party_key')
            ->orderByDesc('amount')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'customer_id' => $row->customer_id ? (int) $row->customer_id : null,
                'name' => $row->name ?: 'Unknown Customer',
                'count' => (int) $row->invoice_count,
                'amount' => (float) $row->amount,
            ])
            ->all();
    }

    private function topSupplierDues(string $currency): array
    {
        return Expense::query()
            ->leftJoin('suppliers', 'suppliers.id', '=', 'expenses.supplier_id')
            ->where('expenses.currency', $currency)
            ->where('expenses.status', 'approved')
            ->where('expenses.due_amount', '>', 0)
            ->selectRaw("COALESCE(CONCAT('supplier:', expenses.supplier_id), CONCAT('name:', COALESCE(expenses.supplier_name, expenses.paid_to))) as party_key")
            ->selectRaw('MAX(expenses.supplier_id) as supplier_id')
            ->selectRaw('MAX(COALESCE(suppliers.name, expenses.supplier_name, expenses.paid_to)) as name')
            ->selectRaw('COUNT(*) as expense_count, SUM(expenses.due_amount) as amount')
            ->groupBy('party_key')
            ->orderByDesc('amount')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'supplier_id' => $row->supplier_id ? (int) $row->supplier_id : null,
                'name' => $row->name ?: 'Unknown Supplier',
                'count' => (int) $row->expense_count,
                'amount' => (float) $row->amount,
            ])
            ->all();
    }

    private function expenseCategories(string $currency, Carbon $from, Carbon $to): array
    {
        return ExpenseItem::query()
            ->join('expenses', 'expenses.id', '=', 'expense_items.expense_id')
            ->join('expense_categories', 'expense_categories.id', '=', 'expense_items.category_id')
            ->whereNull('expenses.deleted_at')
            ->where('expenses.currency', $currency)
            ->where('expenses.status', 'approved')
            ->whereBetween('expenses.expense_date', [$from->toDateString(), $to->toDateString()])
            ->selectRaw('expense_categories.id, expense_categories.name')
            ->selectRaw('COUNT(DISTINCT expenses.id) as expense_count, SUM(expense_items.total_amount) as amount')
            ->groupBy('expense_categories.id', 'expense_categories.name')
            ->orderByDesc('amount')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'id' => (int) $row->id,
                'name' => $row->name,
                'count' => (int) $row->expense_count,
                'amount' => (float) $row->amount,
            ])
            ->all();
    }

    private function attention(string $currency, Carbon $today, Carbon $monthStart, Carbon $monthEnd): array
    {
        $overdueInvoices = $this->activeInvoices($currency)
            ->where('due_amount', '>', 0)
            ->whereDate('due_date', '<', $today)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(due_amount), 0) as amount')
            ->first();

        $overdueExpenses = Expense::query()
            ->where('currency', $currency)
            ->where('status', 'approved')
            ->where('due_amount', '>', 0)
            ->whereDate('due_date', '<', $today)
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(due_amount), 0) as amount')
            ->first();

        $refunds = PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('type', 'refund')
            ->where('status', 'completed')
            ->whereBetween('paid_at', [$monthStart->copy()->startOfDay()->utc(), $monthEnd->copy()->endOfDay()->utc()])
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(amount), 0) as amount')
            ->first();

        $cancelledPayments = PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('status', 'cancelled')
            ->whereBetween('paid_at', [$monthStart->copy()->startOfDay()->utc(), $monthEnd->copy()->endOfDay()->utc()])
            ->selectRaw('COUNT(*) as count, COALESCE(SUM(amount), 0) as amount')
            ->first();

        return [
            'overdue_invoices' => ['count' => (int) $overdueInvoices->count, 'amount' => (float) $overdueInvoices->amount],
            'overdue_supplier_payments' => ['count' => (int) $overdueExpenses->count, 'amount' => (float) $overdueExpenses->amount],
            'refunds_this_month' => ['count' => (int) $refunds->count, 'amount' => (float) $refunds->amount],
            'cancelled_payments_this_month' => ['count' => (int) $cancelledPayments->count, 'amount' => (float) $cancelledPayments->amount],
            'draft_expenses' => Expense::query()->where('currency', $currency)->where('status', 'draft')->count(),
        ];
    }

    private function recentTransactions(string $currency): array
    {
        return PaymentTransaction::query()
            ->with([
                'invoice:id,invoice_no,billing_name',
                'expense:id,expense_no,supplier_id,supplier_name,paid_to',
                'expense.supplier:id,name',
                'source',
                'customer:id,name',
                'originalPayment:id,payment_no',
            ])
            ->where('currency', $currency)
            ->latest('paid_at')
            ->latest('id')
            ->limit(8)
            ->get()
            ->map(function (PaymentTransaction $payment): array {
                $party = $payment->customer?->name
                    ?? $payment->invoice?->billing_name
                    ?? data_get($payment->source, 'customer_name')
                    ?? $payment->expense?->supplier?->name
                    ?? $payment->expense?->supplier_name
                    ?? $payment->expense?->paid_to;

                return [
                    'id' => $payment->id,
                    'payment_no' => $payment->payment_no,
                    'type' => $payment->type,
                    'status' => $payment->status,
                    'direction' => $payment->direction,
                    'amount' => (float) $payment->amount,
                    'currency' => $payment->currency,
                    'method' => $payment->method,
                    'party' => $party,
                    'paid_at' => $payment->paid_at?->toISOString(),
                    'invoice' => $payment->invoice ? ['id' => $payment->invoice->id, 'no' => $payment->invoice->invoice_no] : null,
                    'expense' => $payment->expense ? ['id' => $payment->expense->id, 'no' => $payment->expense->expense_no] : null,
                    'original_payment' => $payment->originalPayment
                        ? ['id' => $payment->originalPayment->id, 'no' => $payment->originalPayment->payment_no]
                        : null,
                ];
            })
            ->all();
    }

    private function metric(float $current, float $previous): array
    {
        return [
            'amount' => $current,
            'previous_amount' => $previous,
            'change' => $this->percentageChange($current, $previous),
        ];
    }

    private function percentageChange(float $current, float $previous): ?float
    {
        if (abs($previous) < 0.01) {
            return abs($current) < 0.01 ? 0 : null;
        }

        return round((($current - $previous) / abs($previous)) * 100, 1);
    }
}
