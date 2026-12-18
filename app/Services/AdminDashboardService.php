<?php

namespace App\Services;

use App\Models\ContactFormSubmission;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Modules\ModuleDashboardSummaryService;
use App\Support\TimezoneDateTime;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Modules\Ecommerce\Models\EcommerceOrder;

class AdminDashboardService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly CustomerService $customerService,
        private readonly ModuleDashboardSummaryService $moduleSummaries,
    ) {}

    public function data(User $user, bool $refresh = false): array
    {
        $cacheKey = "admin-dashboard:v3:user:{$user->id}";

        if ($refresh) {
            Cache::forget($cacheKey);
        }

        return Cache::remember(
            $cacheKey,
            now()->addMinute(),
            fn (): array => $this->build($user, $refresh),
        );
    }

    private function build(User $user, bool $refresh): array
    {
        $currency = $this->currencies->defaultCode();
        $sections = [];

        if ($this->can($user, ['customers'])) {
            $sections['customers'] = $this->customers($user);
        }

        if ($this->can($user, ['ecommerce-orders'])) {
            $sections['orders'] = $this->orders($user);
            $sections['order_trend'] = $this->orderTrend($user);
            $sections['order_daily'] = $this->orderDailyTrend($user);
            $sections['recent_orders'] = $this->recentOrders($user);
        }

        if ($this->can($user, ['proposals', 'quotations', 'invoices'])) {
            $sections['sales'] = $this->sales($user);
        }

        if ($this->can($user, ['accounts-dashboard'])) {
            $sections['finance'] = $this->finance($currency);
        }

        if ($this->can($user, ['contacts'])) {
            $sections['enquiries'] = $this->enquiries($user);
        }

        $moduleSummaries = $this->moduleSummaries->summaries($user, $refresh);

        if ($moduleSummaries !== []) {
            $sections['operational_modules'] = $moduleSummaries;
        }

        return [
            'currency' => $currency,
            'generated_at' => now()->toISOString(),
            'sections' => $sections,
        ];
    }

    private function customers(User $user): array
    {
        $monthStart = now(business_timezone())->startOfMonth()->utc();
        $row = $this->customerService->visibleQuery($user)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active")
            ->selectRaw('SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as new_this_month', [$monthStart])
            ->selectRaw('SUM(CASE WHEN portal_enabled = 1 THEN 1 ELSE 0 END) as with_portal')
            ->first();

        return [
            'total' => (int) $row->total,
            'active' => (int) $row->active,
            'new_this_month' => (int) $row->new_this_month,
            'with_portal' => (int) $row->with_portal,
        ];
    }

    private function sales(User $user): array
    {
        $sales = [];

        if ($this->can($user, ['proposals'])) {
            $sales['proposals'] = $this->documentSummary(Proposal::query()->visibleTo($user));
        }

        if ($this->can($user, ['quotations'])) {
            $sales['quotations'] = $this->documentSummary(Quotation::query()->visibleTo($user));
        }

        if ($this->can($user, ['invoices'])) {
            $invoiceFinancial = Invoice::query()
                ->visibleTo($user)
                ->selectRaw("SUM(CASE WHEN payment_status IN ('unpaid', 'partial') THEN 1 ELSE 0 END) as unpaid")
                ->selectRaw("SUM(CASE WHEN due_amount > 0 AND due_date < ? AND status NOT IN ('cancelled', 'void') THEN 1 ELSE 0 END) as overdue", [today(business_timezone())->toDateString()])
                ->selectRaw("COALESCE(SUM(CASE WHEN due_amount > 0 AND status NOT IN ('cancelled', 'void') THEN due_amount ELSE 0 END), 0) as receivable")
                ->first();
            $sales['invoices'] = [
                ...$this->documentSummary(Invoice::query()->visibleTo($user)),
                'unpaid' => (int) $invoiceFinancial->unpaid,
                'overdue' => (int) $invoiceFinancial->overdue,
                'receivable' => (float) $invoiceFinancial->receivable,
            ];
        }

        return $sales;
    }

    private function documentSummary(Builder $query): array
    {
        $row = (clone $query)
            ->selectRaw('COUNT(*) as total_count')
            ->selectRaw('SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as this_month', [now(business_timezone())->startOfMonth()->utc()])
            ->selectRaw('COALESCE(SUM(total), 0) as total_value')
            ->first();

        return [
            'total' => (int) $row->total_count,
            'this_month' => (int) $row->this_month,
            'value' => (float) $row->total_value,
            'status_counts' => $this->statusCounts($query, 'status'),
        ];
    }

    private function finance(string $currency): array
    {
        $monthStart = now(business_timezone())->startOfMonth()->utc();
        $previousStart = $monthStart->copy()->subMonth();
        $payment = PaymentTransaction::query()
            ->where('currency', $currency)
            ->where('status', 'completed')
            ->where('paid_at', '>=', $previousStart)
            ->selectRaw("COALESCE(SUM(CASE WHEN paid_at >= ? AND type IN ('payment', 'deposit') THEN amount ELSE 0 END), 0) as income", [$monthStart])
            ->selectRaw("COALESCE(SUM(CASE WHEN paid_at >= ? AND type = 'expense_payment' THEN amount ELSE 0 END), 0) as expenses", [$monthStart])
            ->selectRaw("COALESCE(SUM(CASE WHEN paid_at >= ? AND type = 'refund' THEN amount ELSE 0 END), 0) as refunds", [$monthStart])
            ->selectRaw('SUM(CASE WHEN paid_at >= ? THEN 1 ELSE 0 END) as transaction_count', [$monthStart])
            ->selectRaw("SUM(CASE WHEN paid_at >= ? AND type = 'refund' THEN 1 ELSE 0 END) as refund_count", [$monthStart])
            ->selectRaw("COALESCE(SUM(CASE WHEN paid_at < ? AND type IN ('payment', 'deposit') THEN amount ELSE 0 END), 0) as previous_income", [$monthStart])
            ->selectRaw("COALESCE(SUM(CASE WHEN paid_at < ? AND type = 'expense_payment' THEN amount ELSE 0 END), 0) as previous_expenses", [$monthStart])
            ->selectRaw("COALESCE(SUM(CASE WHEN paid_at < ? AND type = 'refund' THEN amount ELSE 0 END), 0) as previous_refunds", [$monthStart])
            ->first();

        $receivables = Invoice::query()
            ->where('currency', $currency)
            ->whereNotIn('status', ['draft', 'cancelled', 'void'])
            ->where('due_amount', '>', 0)
            ->selectRaw('COUNT(*) as total_count, COALESCE(SUM(due_amount), 0) as amount')
            ->selectRaw('COALESCE(SUM(CASE WHEN due_date < ? THEN due_amount ELSE 0 END), 0) as overdue_amount', [today(business_timezone())->toDateString()])
            ->first();

        $expenseSummary = Expense::query()
            ->where('currency', $currency)
            ->selectRaw("SUM(CASE WHEN status = 'approved' AND expense_date >= ? THEN 1 ELSE 0 END) as monthly_count", [$monthStart->toDateString()])
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' AND expense_date >= ? THEN total_amount ELSE 0 END), 0) as monthly_amount", [$monthStart->toDateString()])
            ->selectRaw("SUM(CASE WHEN status = 'approved' AND due_amount > 0 THEN 1 ELSE 0 END) as payable_count")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' AND due_amount > 0 THEN due_amount ELSE 0 END), 0) as payable_amount")
            ->selectRaw("SUM(CASE WHEN status = 'approved' AND due_amount > 0 AND due_date < ? THEN 1 ELSE 0 END) as overdue_count", [today(business_timezone())->toDateString()])
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' AND due_amount > 0 AND due_date < ? THEN due_amount ELSE 0 END), 0) as overdue_amount", [today(business_timezone())->toDateString()])
            ->first();

        $suppliers = Supplier::query()
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active")
            ->first();

        $income = (float) $payment->income;
        $expenses = (float) $payment->expenses;
        $refunds = (float) $payment->refunds;
        $previousProfit = (float) $payment->previous_income
            - (float) $payment->previous_expenses
            - (float) $payment->previous_refunds;

        return [
            'currency' => $currency,
            'summary' => [
                'income' => $this->metric($income, (float) $payment->previous_income),
                'expenses' => $this->metric($expenses, (float) $payment->previous_expenses),
                'profit' => $this->metric($income - $expenses - $refunds, $previousProfit),
                'receivables' => [
                    'amount' => (float) $receivables->amount,
                    'count' => (int) $receivables->total_count,
                    'overdue_amount' => (float) $receivables->overdue_amount,
                ],
                'payables' => [
                    'amount' => (float) $expenseSummary->payable_amount,
                    'count' => (int) $expenseSummary->payable_count,
                    'overdue_amount' => (float) $expenseSummary->overdue_amount,
                ],
            ],
            'operations' => [
                'expenses' => [
                    'count' => (int) $expenseSummary->monthly_count,
                    'amount' => (float) $expenseSummary->monthly_amount,
                ],
                'refunds' => [
                    'count' => (int) $payment->refund_count,
                    'amount' => $refunds,
                ],
                'transactions' => ['count' => (int) $payment->transaction_count],
                'suppliers' => [
                    'total' => (int) $suppliers->total,
                    'active' => (int) $suppliers->active,
                ],
            ],
            'attention' => [
                'overdue_supplier_payments' => [
                    'count' => (int) $expenseSummary->overdue_count,
                    'amount' => (float) $expenseSummary->overdue_amount,
                ],
            ],
        ];
    }

    private function enquiries(User $user): array
    {
        $query = ContactFormSubmission::query();

        if (! $user->isSuperAdmin() && ! $user->hasPermission('contacts-view-all')) {
            $query->whereHas('inboxItem', function (Builder $inboxItem) use ($user): void {
                $inboxItem->where(function (Builder $visible) use ($user): void {
                    $visible->where('assigned_to', $user->id)
                        ->orWhere('created_by', $user->id)
                        ->orWhereHas('assignees', fn (Builder $assignees) => $assignees->whereKey($user->id));
                });
            });
        }

        $row = $query
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status = 'unread' THEN 1 ELSE 0 END) as unread")
            ->selectRaw('SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as this_month', [now(business_timezone())->startOfMonth()->utc()])
            ->first();

        return [
            'total' => (int) $row->total,
            'unread' => (int) $row->unread,
            'this_month' => (int) $row->this_month,
        ];
    }

    private function statusCounts(Builder $query, string $column): array
    {
        return $query
            ->selectRaw("COALESCE(NULLIF({$column}, ''), 'unknown') as label, COUNT(*) as aggregate")
            ->groupBy('label')
            ->pluck('aggregate', 'label')
            ->map(fn ($count): int => (int) $count)
            ->all();
    }

    private function can(User $user, array $permissions): bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        foreach ($permissions as $permission) {
            if ($user->hasPermission($permission)) {
                return true;
            }
        }

        return false;
    }

    private function metric(float $current, float $previous): array
    {
        return [
            'amount' => $current,
            'previous_amount' => $previous,
            'change' => abs($previous) < 0.01
                ? (abs($current) < 0.01 ? 0 : null)
                : round((($current - $previous) / abs($previous)) * 100, 1),
        ];
    }
    /** Orders the user may see: everything with the orders permission, otherwise only orders assigned to them. */
    private function visibleOrders(User $user): Builder
    {
        $query = EcommerceOrder::query();

        if (! $user->isSuperAdmin() && ! $user->hasPermission('ecommerce-orders')) {
            $query->where('assigned_to', $user->id);
        }

        return $query;
    }

    private function orders(User $user): array
    {
        $monthStart = now(business_timezone())->startOfMonth()->utc();
        $query = $this->visibleOrders($user);
        $row = (clone $query)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw('SUM(CASE WHEN created_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as today_count', [TimezoneDateTime::startOfDay(), TimezoneDateTime::endOfDay()])
            ->selectRaw('SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as this_month', [$monthStart])
            ->selectRaw("SUM(CASE WHEN order_status IN ('pending', 'confirmed', 'processing', 'ready_to_ship', 'partially_shipped', 'shipped') THEN 1 ELSE 0 END) as open")
            ->selectRaw("SUM(CASE WHEN order_status = 'completed' THEN 1 ELSE 0 END) as completed")
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_status <> 'paid' AND order_status <> 'cancelled' THEN grand_total ELSE 0 END), 0) as due_amount")
            ->first();

        return [
            'total' => (int) $row->total,
            'today' => (int) $row->today_count,
            'this_month' => (int) $row->this_month,
            'open' => (int) $row->open,
            'completed' => (int) $row->completed,
            'due_amount' => (float) $row->due_amount,
            'status_counts' => $this->statusCounts($query, 'order_status'),
        ];
    }

    private function recentOrders(User $user): array
    {
        return $this->visibleOrders($user)
            ->latest()
            ->limit(7)
            ->get([
                'id', 'order_number', 'customer_name', 'currency', 'grand_total',
                'order_status', 'payment_status', 'placed_at', 'created_at',
            ])
            ->map(fn (EcommerceOrder $order): array => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'customer' => $order->customer_name ?: 'Guest customer',
                'currency' => $order->currency,
                'grand_total' => (float) $order->grand_total,
                'due_amount' => $order->payment_status === 'paid' ? 0.0 : (float) $order->grand_total,
                'order_status' => $order->order_status,
                'payment_status' => $order->payment_status,
                'placed_at' => ($order->placed_at ?? $order->created_at)?->toDateString(),
                'created_at' => $order->created_at?->toISOString(),
            ])
            ->all();
    }

    private function orderTrend(User $user): array
    {
        $from = now(business_timezone())->startOfMonth()->subMonths(5);
        $rows = $this->orderTotalsByPeriod($user, $from, '%Y-%m');

        $trend = [];
        for ($month = $from->copy(); $month->lte(now(business_timezone())->endOfMonth()); $month->addMonth()) {
            $period = $month->format('Y-m');
            $row = $rows->get($period);
            $trend[] = [
                'period' => $period,
                'label' => $month->format('M'),
                'orders' => (int) ($row?->orders ?? 0),
                'value' => (float) ($row?->value ?? 0),
            ];
        }

        return $trend;
    }

    /** One entry per day for the last 30 days; the last entry is today so far. */
    private function orderDailyTrend(User $user): array
    {
        $today = now(business_timezone())->startOfDay();
        $from = $today->copy()->subDays(29);
        $rows = $this->orderTotalsByPeriod($user, $from, '%Y-%m-%d');

        $trend = [];
        for ($day = $from->copy(); $day->lte($today); $day->addDay()) {
            $period = $day->format('Y-m-d');
            $row = $rows->get($period);
            $trend[] = [
                'period' => $period,
                'label' => $day->format('j M'),
                'full_label' => $day->format('D, j M'),
                'orders' => (int) ($row?->orders ?? 0),
                'value' => (float) ($row?->value ?? 0),
            ];
        }

        return $trend;
    }

    /** Order count and gross value since $from, grouped by a MySQL date format in the business timezone. */
    private function orderTotalsByPeriod(User $user, CarbonInterface $from, string $periodFormat): Collection
    {
        $localCreatedAt = TimezoneDateTime::localSql('created_at', $from, now());

        return $this->visibleOrders($user)
            ->where('created_at', '>=', $from->copy()->utc())
            ->where('order_status', '!=', 'cancelled')
            ->selectRaw("DATE_FORMAT({$localCreatedAt}, '{$periodFormat}') as period, COUNT(*) as orders, COALESCE(SUM(grand_total), 0) as value")
            ->groupBy('period')
            ->get()
            ->keyBy('period');
    }
}
