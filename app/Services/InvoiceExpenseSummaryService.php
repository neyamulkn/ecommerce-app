<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Invoice;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Modules\Ecommerce\Models\EcommerceOrder;

class InvoiceExpenseSummaryService
{
    public function forInvoice(Invoice $invoice): ?array
    {
        $rows = Expense::query()->where(function ($query) use ($invoice): void {
            $query->where(fn ($source) => $source->where('source_type', $invoice->getMorphClass())->where('source_id', $invoice->id));

            // Costs logged against the order this invoice bills also count toward its profit.
            if ($invoice->source_type === EcommerceOrder::MORPH_CLASS && $invoice->source_id) {
                $query->orWhere(fn ($source) => $source->where('source_type', EcommerceOrder::MORPH_CLASS)->where('source_id', $invoice->source_id));
            }
        })->select('currency')->selectRaw('COUNT(*) as expense_count')
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' THEN total_amount ELSE 0 END), 0) as approved_total")
            ->groupBy('currency')->get();

        if ($rows->isEmpty()) {
            return null;
        }

        $hasOtherCurrency = $rows->contains(fn ($row) => $row->currency !== $invoice->currency && (float) $row->approved_total !== 0.0);
        $expenseTotal = round((float) ($rows->firstWhere('currency', $invoice->currency)?->approved_total ?? 0), 2);
        $active = ! in_array($invoice->status, ['draft', 'cancelled', 'void'], true);

        return [
            'currency' => $invoice->currency,
            'invoice_income' => $active ? (float) $invoice->total : 0.0,
            'approved_expenses' => $expenseTotal,
            'profit' => $hasOtherCurrency ? null : round(($active ? (float) $invoice->total : 0.0) - $expenseTotal, 2),
            'has_other_currency' => $hasOtherCurrency,
            'expense_totals' => $rows->map(fn ($row) => ['currency' => $row->currency, 'total' => (float) $row->approved_total])->all(),
        ];
    }

    public function forPeriod(
        string $currency,
        Carbon $from,
        Carbon $to,
        ?string $module = null,
    ): array {
        $invoices = Invoice::query()
            ->where('currency', strtoupper($currency))
            ->whereNotIn('status', ['draft', 'cancelled', 'void'])
            ->whereBetween('issue_date', [$from->toDateString(), $to->toDateString()]);
        $expenses = Expense::query()
            ->where('currency', strtoupper($currency))
            ->where('status', 'approved')
            ->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()]);

        if ($module) {
            $this->applyModuleFilter($invoices, 'module_key', $module);
            $this->applyModuleFilter($expenses, 'module_key', $module);
        }

        return [
            'invoices' => $this->aggregate($invoices, 'total'),
            'expenses' => $this->aggregate($expenses, 'total_amount'),
        ];
    }

    private function aggregate(Builder $query, string $totalColumn): array
    {
        $today = today(business_timezone())->toDateString();
        $row = $query
            ->selectRaw('COUNT(*) as record_count')
            ->selectRaw("COALESCE(SUM({$totalColumn}), 0) as total_amount")
            ->selectRaw('COALESCE(SUM(paid_amount), 0) as paid_amount')
            ->selectRaw('COALESCE(SUM(due_amount), 0) as due_amount')
            ->selectRaw('COALESCE(SUM(CASE WHEN due_amount <= 0.009 THEN 1 ELSE 0 END), 0) as paid_count')
            ->selectRaw('COALESCE(SUM(CASE WHEN paid_amount > 0.009 AND due_amount > 0.009 THEN 1 ELSE 0 END), 0) as partial_count')
            ->selectRaw('COALESCE(SUM(CASE WHEN paid_amount <= 0.009 AND due_amount > 0.009 THEN 1 ELSE 0 END), 0) as unpaid_count')
            ->selectRaw('COALESCE(SUM(CASE WHEN due_amount > 0.009 AND due_date < ? THEN 1 ELSE 0 END), 0) as overdue_count', [$today])
            ->selectRaw('COALESCE(SUM(CASE WHEN due_amount > 0.009 AND due_date < ? THEN due_amount ELSE 0 END), 0) as overdue_amount', [$today])
            ->first();

        return [
            'count' => (int) $row->record_count,
            'total' => (float) $row->total_amount,
            'paid' => (float) $row->paid_amount,
            'due' => (float) $row->due_amount,
            'paid_count' => (int) $row->paid_count,
            'partial_count' => (int) $row->partial_count,
            'unpaid_count' => (int) $row->unpaid_count,
            'overdue_count' => (int) $row->overdue_count,
            'overdue_amount' => (float) $row->overdue_amount,
        ];
    }

    private function applyModuleFilter(Builder $query, string $column, string $module): void
    {
        if ($module === 'general') {
            $query->where(fn (Builder $query) => $query->whereNull($column)->orWhere($column, 'general'));

            return;
        }

        $query->where($column, $module);
    }
}
