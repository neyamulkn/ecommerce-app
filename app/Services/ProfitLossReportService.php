<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\ExpenseItem;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Services\Modules\ModuleOptionService;
use App\Support\TimezoneDateTime;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class ProfitLossReportService
{
    public function __construct(
        private readonly ModuleOptionService $modules,
        private readonly CurrencyService $currencies,
        private readonly InvoiceExpenseSummaryService $invoiceExpenseSummary,
    ) {}

    public function cashIncomeSources(string $currency, Carbon $from, Carbon $to, float $totalIncome): array
    {
        $advanceAmount = (float) PaymentTransaction::query()
            ->where('currency', strtoupper($currency))
            ->where('status', 'completed')
            ->where('type', 'deposit')
            ->whereBetween('paid_at', [$from->copy()->startOfDay()->utc(), $to->copy()->endOfDay()->utc()])
            ->sum('amount');
        $rows = collect($this->incomeSources(
            'cash',
            strtoupper($currency),
            null,
            $from->copy()->startOfDay(),
            $to->copy()->endOfDay(),
            max(0, $totalIncome - $advanceAmount),
        ));

        if ($advanceAmount > 0) {
            $rows->push(['name' => 'Customer Advances', 'amount' => round($advanceAmount, 2)]);
        }

        return $rows->sortByDesc('amount')->values()->all();
    }

    public function generate(array $filters, bool $refresh = false): array
    {
        $currency = $this->currencies->defaultCode();
        $basis = $filters['basis'];
        $module = $filters['module_key'] ?? null;
        $from = Carbon::parse($filters['date_from'], business_timezone())->startOfDay();
        $to = Carbon::parse($filters['date_to'], business_timezone())->endOfDay();
        $cacheKey = implode(':', ['profit-loss-report:v4', $basis, $currency, $module ?: 'all', $from->toDateString(), $to->toDateString()]);

        if ($refresh) {
            Cache::forget($cacheKey);
        }

        return Cache::remember(
            $cacheKey,
            now()->addMinute(),
            fn (): array => $this->build($basis, $currency, $module, $from, $to),
        );
    }

    public function exportData(array $filters, bool $includeAllRecords): array
    {
        $currency = $this->currencies->defaultCode();
        $from = Carbon::parse($filters['date_from'], business_timezone())->startOfDay();
        $to = Carbon::parse($filters['date_to'], business_timezone())->endOfDay();

        return $this->build(
            $filters['basis'],
            $currency,
            $filters['module_key'] ?? null,
            $from,
            $to,
            $includeAllRecords ? null : 50,
        );
    }

    private function build(string $basis, string $currency, ?string $module, Carbon $from, Carbon $to, ?int $recordLimit = 50): array
    {
        $current = $this->totals($basis, $currency, $module, $from, $to);
        $days = (int) $from->copy()->startOfDay()->diffInDays($to->copy()->startOfDay()) + 1;
        $previousTo = $from->copy()->subDay()->endOfDay();
        $previousFrom = $previousTo->copy()->subDays($days - 1)->startOfDay();
        $previous = $this->totals($basis, $currency, $module, $previousFrom, $previousTo);
        $profit = $current['income'] - $current['refunds'] - $current['expenses'];
        $previousProfit = $previous['income'] - $previous['refunds'] - $previous['expenses'];

        return [
            'filters' => [
                'basis' => $basis,
                'currency' => $currency,
                'module_key' => $module,
                'date_from' => $from->toDateString(),
                'date_to' => $to->toDateString(),
            ],
            'generated_at' => now()->toISOString(),
            'modules' => collect([['value' => '', 'label' => 'All Business Modules']])
                ->merge($this->modules->activeOptions()->map(fn (array $item): array => ['value' => $item['value'], 'label' => $item['label']]))
                ->push(['value' => 'general', 'label' => 'General / Office'])
                ->unique('value')->values()->all(),
            'summary' => [
                'income' => $this->metric($current['income'], $previous['income']),
                'refunds' => $this->metric($current['refunds'], $previous['refunds']),
                'net_income' => $current['income'] - $current['refunds'],
                'expenses' => $this->metric($current['expenses'], $previous['expenses']),
                'profit' => $this->metric($profit, $previousProfit),
                'margin' => $current['income'] > 0 ? round(($profit / $current['income']) * 100, 1) : 0,
            ],
            'invoice_expense_summary' => $this->invoiceExpenseSummary->forPeriod($currency, $from, $to, $module),
            'trend' => $this->monthlyTrend($basis, $currency, $module, $from, $to),
            'income_sources' => $this->incomeSources($basis, $currency, $module, $from, $to, $current['income']),
            'expense_categories' => $this->expenseCategories($basis, $currency, $module, $from, $to),
            'payment_methods' => $this->paymentMethods($currency, $module, $from, $to),
            'records' => $this->records($basis, $currency, $module, $from, $to, $recordLimit),
        ];
    }

    private function totals(string $basis, string $currency, ?string $module, Carbon $from, Carbon $to): array
    {
        if ($basis === 'cash') {
            $row = $this->payments($currency, $module, $from, $to)
                ->selectRaw("COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0) as income")
                ->selectRaw("COALESCE(SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END), 0) as refunds")
                ->selectRaw("COALESCE(SUM(CASE WHEN type = 'expense_payment' THEN amount ELSE 0 END), 0) as expenses")
                ->first();

            return ['income' => (float) $row->income, 'refunds' => (float) $row->refunds, 'expenses' => (float) $row->expenses];
        }

        return [
            'income' => (float) $this->invoices($currency, $module, $from, $to)->sum('total'),
            'refunds' => (float) $this->payments($currency, $module, $from, $to)->where('type', 'refund')->sum('amount'),
            'expenses' => (float) $this->expenses($currency, $module, $from, $to)->sum('total_amount'),
        ];
    }

    private function monthlyTrend(string $basis, string $currency, ?string $module, Carbon $from, Carbon $to): array
    {
        $localPaidAt = TimezoneDateTime::localSql('paid_at', $from, $to);
        $income = $basis === 'cash'
            ? $this->payments($currency, $module, $from, $to)->where('type', 'payment')
                ->selectRaw("DATE_FORMAT({$localPaidAt}, '%Y-%m') period, SUM(amount) amount")->groupBy('period')->pluck('amount', 'period')
            : $this->invoices($currency, $module, $from, $to)
                ->selectRaw("DATE_FORMAT(issue_date, '%Y-%m') period, SUM(total) amount")->groupBy('period')->pluck('amount', 'period');
        $refunds = $this->payments($currency, $module, $from, $to)->where('type', 'refund')
            ->selectRaw("DATE_FORMAT({$localPaidAt}, '%Y-%m') period, SUM(amount) amount")->groupBy('period')->pluck('amount', 'period');
        $expenses = $basis === 'cash'
            ? $this->payments($currency, $module, $from, $to)->where('type', 'expense_payment')
                ->selectRaw("DATE_FORMAT({$localPaidAt}, '%Y-%m') period, SUM(amount) amount")->groupBy('period')->pluck('amount', 'period')
            : $this->expenses($currency, $module, $from, $to)
                ->selectRaw("DATE_FORMAT(expense_date, '%Y-%m') period, SUM(total_amount) amount")->groupBy('period')->pluck('amount', 'period');

        $rows = [];
        for ($month = $from->copy()->startOfMonth(); $month->lte($to); $month->addMonth()) {
            $period = $month->format('Y-m');
            $incomeAmount = (float) ($income[$period] ?? 0);
            $refundAmount = (float) ($refunds[$period] ?? 0);
            $expenseAmount = (float) ($expenses[$period] ?? 0);
            $rows[] = ['period' => $period, 'label' => $month->format('M Y'), 'income' => $incomeAmount, 'refunds' => $refundAmount,
                'expenses' => $expenseAmount, 'profit' => $incomeAmount - $refundAmount - $expenseAmount];
        }

        return $rows;
    }

    private function incomeSources(
        string $basis,
        string $currency,
        ?string $module,
        Carbon $from,
        Carbon $to,
        float $totalIncome,
    ): array {
        $itemTotals = DB::table('invoice_items')
            ->selectRaw('invoice_id, SUM(total) as item_total')
            ->groupBy('invoice_id');

        if ($basis === 'cash') {
            $query = DB::table('payment_transactions as payments')
                ->leftJoin('invoices', 'invoices.id', '=', 'payments.invoice_id')
                ->leftJoinSub($itemTotals, 'invoice_item_totals', fn ($join) => $join->on('invoice_item_totals.invoice_id', '=', 'invoices.id'))
                ->leftJoin('invoice_items', 'invoice_items.invoice_id', '=', 'invoices.id')
                ->where('payments.currency', $currency)
                ->where('payments.status', 'completed')
                ->where('payments.type', 'payment')
                ->whereBetween('payments.paid_at', [$from->copy()->utc(), $to->copy()->utc()])
                ->when($module, fn ($query) => $this->queryModuleFilter($query, 'payments.module_key', $module))
                ->selectRaw("COALESCE(NULLIF(invoice_items.title, ''), NULLIF(invoices.source_type, ''), 'Direct / Unallocated Income') as source")
                ->selectRaw('SUM(CASE WHEN invoice_item_totals.item_total > 0 THEN payments.amount * invoice_items.total / invoice_item_totals.item_total ELSE payments.amount END) as amount')
                ->groupBy('source');
        } else {
            $query = DB::table('invoices')
                ->leftJoinSub($itemTotals, 'invoice_item_totals', fn ($join) => $join->on('invoice_item_totals.invoice_id', '=', 'invoices.id'))
                ->leftJoin('invoice_items', 'invoice_items.invoice_id', '=', 'invoices.id')
                ->whereNull('invoices.deleted_at')
                ->where('invoices.currency', $currency)
                ->whereNotIn('invoices.status', ['draft', 'cancelled', 'void'])
                ->whereBetween('invoices.issue_date', [$from->toDateString(), $to->toDateString()])
                ->when($module, fn ($query) => $this->queryModuleFilter($query, 'invoices.module_key', $module))
                ->selectRaw("COALESCE(NULLIF(invoice_items.title, ''), NULLIF(invoices.source_type, ''), 'Direct / Unallocated Income') as source")
                ->selectRaw('SUM(CASE WHEN invoice_item_totals.item_total > 0 THEN invoices.total * invoice_items.total / invoice_item_totals.item_total ELSE invoices.total END) as amount')
                ->groupBy('source');
        }

        $rows = $query->orderByDesc('amount')->get()
            ->map(fn ($row): array => ['name' => $row->source, 'amount' => round((float) $row->amount, 2)]);
        $allocated = (float) $rows->sum('amount');
        $difference = round($totalIncome - $allocated, 2);

        if (abs($difference) >= 0.01) {
            $unallocated = $rows->firstWhere('name', 'Direct / Unallocated Income');
            if ($unallocated) {
                $rows = $rows->map(fn (array $row): array => $row['name'] === 'Direct / Unallocated Income'
                    ? [...$row, 'amount' => round($row['amount'] + $difference, 2)]
                    : $row);
            } else {
                $rows->push(['name' => 'Direct / Unallocated Income', 'amount' => $difference]);
            }
        }

        $rows = $rows->sortByDesc('amount')->values();
        if ($rows->count() > 10) {
            $other = (float) $rows->slice(9)->sum('amount');
            $rows = $rows->take(9)->push(['name' => 'Other Income Sources', 'amount' => round($other, 2)]);
        }

        return $rows->values()->all();
    }

    private function paymentMethods(string $currency, ?string $module, Carbon $from, Carbon $to): array
    {
        return $this->payments($currency, $module, $from, $to)
            ->selectRaw("COALESCE(NULLIF(method, ''), 'other') as method")
            ->selectRaw("SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END) as income")
            ->selectRaw("SUM(CASE WHEN type = 'expense_payment' THEN amount ELSE 0 END) as expenses")
            ->selectRaw("SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END) as refunds")
            ->selectRaw("SUM(CASE WHEN type = 'payment' THEN amount WHEN type IN ('expense_payment', 'refund') THEN -amount ELSE 0 END) as net")
            ->selectRaw('COUNT(*) as count')
            ->groupBy('method')
            ->orderByDesc('income')
            ->get()
            ->map(fn ($row): array => [
                'method' => $row->method,
                'count' => (int) $row->count,
                'income' => (float) $row->income,
                'expenses' => (float) $row->expenses,
                'refunds' => (float) $row->refunds,
                'net' => (float) $row->net,
            ])
            ->all();
    }

    private function expenseCategories(string $basis, string $currency, ?string $module, Carbon $from, Carbon $to): array
    {
        if ($basis === 'cash') {
            $itemTotals = DB::table('expense_items')
                ->selectRaw('expense_id, SUM(total_amount) as item_total')
                ->groupBy('expense_id');

            return DB::table('payment_transactions as payments')
                ->join('expenses', 'expenses.id', '=', 'payments.expense_id')
                ->leftJoinSub($itemTotals, 'expense_item_totals', fn ($join) => $join->on('expense_item_totals.expense_id', '=', 'expenses.id'))
                ->join('expense_items', 'expense_items.expense_id', '=', 'expenses.id')
                ->leftJoin('expense_categories', 'expense_categories.id', '=', 'expense_items.category_id')
                ->whereNull('expenses.deleted_at')
                ->where('payments.currency', $currency)
                ->where('payments.status', 'completed')
                ->where('payments.type', 'expense_payment')
                ->when($module, fn ($query) => $this->queryModuleFilter($query, 'payments.module_key', $module))
                ->whereBetween('payments.paid_at', [$from->copy()->utc(), $to->copy()->utc()])
                ->selectRaw('expense_categories.id, expense_categories.name, COUNT(DISTINCT expenses.id) count')
                ->selectRaw('SUM(CASE WHEN expense_item_totals.item_total > 0 THEN payments.amount * expense_items.total_amount / expense_item_totals.item_total ELSE 0 END) amount')
                ->groupBy('expense_categories.id', 'expense_categories.name')
                ->orderByDesc('amount')
                ->limit(10)
                ->get()
                ->map(fn ($row): array => [
                    'id' => $row->id === null ? null : (int) $row->id,
                    'name' => $row->name ?? '-',
                    'count' => (int) $row->count,
                    'amount' => round((float) $row->amount, 2),
                ])
                ->all();
        }

        return ExpenseItem::query()->join('expenses', 'expenses.id', '=', 'expense_items.expense_id')
            ->leftJoin('expense_categories', 'expense_categories.id', '=', 'expense_items.category_id')
            ->whereNull('expenses.deleted_at')->where('expenses.currency', $currency)->where('expenses.status', 'approved')
            ->when($module, fn ($query) => $this->moduleFilter($query, 'expenses.module_key', $module))
            ->whereBetween('expenses.expense_date', [$from->toDateString(), $to->toDateString()])
            ->selectRaw('expense_categories.id, expense_categories.name, COUNT(DISTINCT expenses.id) count, SUM(expense_items.total_amount) amount')
            ->groupBy('expense_categories.id', 'expense_categories.name')->orderByDesc('amount')->limit(10)->get()
            ->map(fn ($row): array => ['id' => $row->id === null ? null : (int) $row->id, 'name' => $row->name ?? '-', 'count' => (int) $row->count, 'amount' => (float) $row->amount])->all();
    }

    private function records(string $basis, string $currency, ?string $module, Carbon $from, Carbon $to, ?int $limit = 50): array
    {
        if ($basis === 'cash') {
            return $this->payments($currency, $module, $from, $to)->with([
                'invoice:id,invoice_no,billing_name,total,paid_amount,due_amount,due_date,payment_status',
                'expense:id,expense_no,supplier_name,paid_to,total_amount,paid_amount,due_amount,due_date,payment_status',
                'customer:id,name',
            ])
                ->latest('paid_at')->when($limit !== null, fn (Builder $query) => $query->limit($limit))->get()->map(fn (PaymentTransaction $row): array => [
                    'id' => $row->id, 'number' => $row->payment_no, 'date' => $row->paid_at?->toDateString(), 'type' => $row->type,
                    'party' => $row->customer?->name ?? $row->invoice?->billing_name ?? $row->expense?->supplier_name ?? $row->expense?->paid_to,
                    'module' => $row->module_key ?: 'general', 'amount' => (float) $row->amount,
                    'total' => $row->invoice
                        ? (float) $row->invoice->total
                        : ($row->expense ? (float) $row->expense->total_amount : null),
                    'paid' => (float) $row->amount,
                    'due' => $row->invoice
                        ? (float) $row->invoice->due_amount
                        : ($row->expense ? (float) $row->expense->due_amount : null),
                    'payment_status' => $row->invoice
                        ? $this->paymentDisplayStatus($row->invoice)
                        : ($row->expense ? $this->paymentDisplayStatus($row->expense) : 'completed'),
                    'invoice_id' => $row->invoice_id, 'expense_id' => $row->expense_id,
                ])->all();
        }

        $sourceLimit = $limit === null ? null : max(1, (int) ceil($limit / 2));
        $invoices = $this->invoices($currency, $module, $from, $to)->latest('issue_date')->when($sourceLimit !== null, fn (Builder $query) => $query->limit($sourceLimit))->get()
            ->map(fn (Invoice $row): array => ['id' => $row->id, 'number' => $row->invoice_no, 'date' => $row->issue_date?->toDateString(),
                'type' => 'income', 'party' => $row->billing_name, 'module' => $row->module_key ?: 'general', 'amount' => (float) $row->total,
                'total' => (float) $row->total, 'paid' => (float) $row->paid_amount, 'due' => (float) $row->due_amount,
                'payment_status' => $this->paymentDisplayStatus($row),
                'invoice_id' => $row->id, 'expense_id' => null]);
        $expenses = $this->expenses($currency, $module, $from, $to)->latest('expense_date')->when($sourceLimit !== null, fn (Builder $query) => $query->limit($sourceLimit))->get()
            ->map(fn (Expense $row): array => ['id' => $row->id, 'number' => $row->expense_no, 'date' => $row->expense_date?->toDateString(),
                'type' => 'expense', 'party' => $row->supplier_name ?? $row->paid_to, 'module' => $row->module_key ?: 'general', 'amount' => (float) $row->total_amount,
                'total' => (float) $row->total_amount, 'paid' => (float) $row->paid_amount, 'due' => (float) $row->due_amount,
                'payment_status' => $this->paymentDisplayStatus($row),
                'invoice_id' => null, 'expense_id' => $row->id]);
        $refunds = $this->payments($currency, $module, $from, $to)->where('type', 'refund')->with(['invoice:id,invoice_no,billing_name', 'customer:id,name'])
            ->latest('paid_at')->when($sourceLimit !== null, fn (Builder $query) => $query->limit($sourceLimit))->get()->map(fn (PaymentTransaction $row): array => [
                'id' => $row->id, 'number' => $row->payment_no, 'date' => $row->paid_at?->toDateString(), 'type' => 'refund',
                'party' => $row->customer?->name ?? $row->invoice?->billing_name, 'module' => $row->module_key ?: 'general',
                'amount' => (float) $row->amount, 'invoice_id' => $row->invoice_id, 'expense_id' => null,
                'total' => null, 'paid' => null, 'due' => null, 'payment_status' => 'completed',
            ]);

        return $invoices->merge($expenses)->merge($refunds)->sortByDesc('date')->values()->all();
    }

    private function payments(string $currency, ?string $module, Carbon $from, Carbon $to): Builder
    {
        return PaymentTransaction::query()->where('currency', $currency)->where('status', 'completed')
            ->whereIn('type', ['payment', 'expense_payment', 'refund'])
            ->when($module, fn ($query) => $this->moduleFilter($query, 'module_key', $module))
            ->whereBetween('paid_at', [$from->copy()->utc(), $to->copy()->utc()]);
    }

    private function invoices(string $currency, ?string $module, Carbon $from, Carbon $to): Builder
    {
        return Invoice::query()->where('currency', $currency)->whereNotIn('status', ['draft', 'cancelled', 'void'])
            ->when($module, fn ($query) => $this->moduleFilter($query, 'module_key', $module))
            ->whereBetween('issue_date', [$from->toDateString(), $to->toDateString()]);
    }

    private function expenses(string $currency, ?string $module, Carbon $from, Carbon $to): Builder
    {
        return Expense::query()->where('currency', $currency)->where('status', 'approved')
            ->when($module, fn ($query) => $this->moduleFilter($query, 'module_key', $module))
            ->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()]);
    }

    private function moduleFilter(Builder $query, string $column, string $module): Builder
    {
        return $module === 'general'
            ? $query->where(fn ($query) => $query->whereNull($column)->orWhere($column, 'general'))
            : $query->where($column, $module);
    }

    private function queryModuleFilter(QueryBuilder $query, string $column, string $module): QueryBuilder
    {
        return $module === 'general'
            ? $query->where(fn ($query) => $query->whereNull($column)->orWhere($column, 'general'))
            : $query->where($column, $module);
    }

    private function metric(float $current, float $previous): array
    {
        return ['amount' => $current, 'previous_amount' => $previous, 'change' => abs($previous) < 0.01
            ? (abs($current) < 0.01 ? 0 : null)
            : round((($current - $previous) / abs($previous)) * 100, 1)];
    }

    private function paymentDisplayStatus(Invoice|Expense $record): string
    {
        if ((float) $record->due_amount > 0 && $record->due_date?->lt(today())) {
            return 'overdue';
        }

        return $record->payment_status;
    }
}
