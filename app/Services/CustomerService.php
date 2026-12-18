<?php

namespace App\Services;

use App\Models\ActivityTimeline;
use App\Models\Attachment;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Support\TimezoneDateTime;
use App\Support\UniqueIdGenerator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use LogicException;
use Modules\Ecommerce\Models\EcommerceOrder;

class CustomerService
{
    public function __construct(
        private readonly ActivityTimelineService $activityTimeline,
        private readonly AttachmentRegistryService $attachments,
    ) {}

    public function stats(?User $user = null): array
    {
        $startOfMonth = now(business_timezone())->startOfMonth()->utc();
        $startOfNextMonth = $startOfMonth->copy()->setTimezone(business_timezone())->addMonth()->utc();
        $visibleCustomers = $this->visibleQuery($user);
        $stats = (clone $visibleCustomers)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw(
                'SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END) as new_this_month',
                [$startOfMonth, $startOfNextMonth],
            )
            ->selectRaw("SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) as inactive")
            ->first();
        $withOrders = (clone $visibleCustomers)
            ->whereExists($this->linkedOrderQuery()->selectRaw('1')->toBase())
            ->count();

        return [
            'total' => (int) ($stats?->total ?? 0),
            'new_this_month' => (int) ($stats?->new_this_month ?? 0),
            'with_orders' => $withOrders,
            'inactive' => (int) ($stats?->inactive ?? 0),
            'filter_options' => [
                'customer_types' => $this->distinctValues('customer_type', $user),
                'statuses' => $this->distinctValues('status', $user),
                'priorities' => $this->distinctValues('priority', $user),
            ],
        ];
    }

    public function profileStats(Builder $orders, Builder $invoices, ?EcommerceOrder $lastOrder): array
    {
        $issuedInvoices = (clone $invoices)
            ->whereNotIn('status', ['draft', 'cancelled', 'void'])
            ->select('currency')
            ->selectRaw('COUNT(*) as invoice_count, COALESCE(SUM(total), 0) as total_spent, COALESCE(SUM(due_amount), 0) as total_due')
            ->groupBy('currency')->get();

        // Orders not invoiced yet still count as spending; their full total is due.
        $unbilledOrders = (clone $orders)
            ->whereNotIn('order_status', ['cancelled'])
            ->whereDoesntHave('invoices', fn (Builder $query) => $query->where('status', '!=', 'draft'))
            ->select('currency')
            ->selectRaw("COALESCE(SUM(grand_total), 0) as total_spent, COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN 0 ELSE grand_total END), 0) as total_due")
            ->groupBy('currency')->get();

        $financialTotals = $issuedInvoices->concat($unbilledOrders)->groupBy('currency')
            ->map(fn ($rows, $currency): array => [
                'currency' => $currency,
                'total_spent' => round((float) $rows->sum('total_spent'), 2),
                'total_due' => round((float) $rows->sum('total_due'), 2),
            ])->sortKeys()->values();
        $currency = app(CurrencyService::class)->defaultCode();
        $primaryTotals = $financialTotals->firstWhere('currency', $currency) ?? $financialTotals->first();

        return [
            'total_orders' => (clone $orders)->count(),
            'total_spent' => $primaryTotals['total_spent'] ?? 0,
            'total_due' => $primaryTotals['total_due'] ?? 0,
            'currency' => $primaryTotals['currency'] ?? $currency,
            'financial_totals' => $financialTotals->all(),
            'issued_invoices' => (int) $issuedInvoices->sum('invoice_count'),
            'last_order' => $lastOrder ? [
                'order_number' => $lastOrder->order_number,
                'date' => $lastOrder->placed_at ?? $lastOrder->created_at,
            ] : null,
        ];
    }

    /** The customer's ecommerce orders: linked to the record, or guest orders placed with its email or phone. */
    public function profileOrdersQuery(Customer $customer): Builder
    {
        return EcommerceOrder::query()->where(function (Builder $query) use ($customer): void {
            $query->where('customer_id', $customer->id)
                ->orWhere(function (Builder $query) use ($customer): void {
                    $query->whereNull('customer_id')->where(function (Builder $contacts) use ($customer): void {
                        $contacts->whereRaw('1 = 0')
                            ->when($customer->email, fn ($q, $email) => $q->orWhere('customer_email', $email))
                            ->when($customer->phone, fn ($q, $phone) => $q->orWhere('customer_phone', $phone));
                    });
                });
        });
    }

    public function profileInvoicesQuery(Customer $customer, Builder $orders): Builder
    {
        return Invoice::query()->where(function (Builder $query) use ($customer, $orders): void {
            $query->where('customer_id', $customer->id)
                ->orWhere(function (Builder $query) use ($customer, $orders): void {
                    $query->whereNull('customer_id')->where(function (Builder $links) use ($customer, $orders): void {
                        $links->where(fn ($q) => $q->where('source_type', 'customer')->where('source_id', $customer->id))
                            ->orWhere(fn ($q) => $q->where('source_type', EcommerceOrder::MORPH_CLASS)->whereIn('source_id', (clone $orders)->select('id')))
                            ->when($customer->email, fn ($q, $email) => $q->orWhere('billing_email', $email))
                            ->when($customer->phone, fn ($q, $phone) => $q->orWhere('billing_phone', $phone));
                    });
                });
        });
    }

    public function profileTransactionsQuery(Customer $customer): Builder
    {
        $orders = $this->profileOrdersQuery($customer);
        $invoices = $this->profileInvoicesQuery($customer, $orders)->withTrashed();
        $belongsToCustomer = function (Builder $query) use ($customer, $orders, $invoices): void {
            $query->where('customer_id', $customer->id)
                ->orWhere(function (Builder $query) use ($customer, $orders, $invoices): void {
                    $query->whereNull('customer_id')->where(function (Builder $links) use ($customer, $orders, $invoices): void {
                        $links->whereIn('invoice_id', (clone $invoices)->select('id'))
                            ->orWhere(fn ($q) => $q->where('source_type', 'customer')->where('source_id', $customer->id))
                            ->orWhere(fn ($q) => $q->where('source_type', EcommerceOrder::MORPH_CLASS)->whereIn('source_id', (clone $orders)->select('id')));
                    });
                });
        };

        return PaymentTransaction::query()->where(function (Builder $query) use ($belongsToCustomer): void {
            $query->where($belongsToCustomer)
                ->orWhere(fn ($q) => $q->whereNull('customer_id')->whereHas('originalPayment', $belongsToCustomer));
        });
    }

    public function profilePayments(Customer $customer, int $perPage = 20, int $page = 1): LengthAwarePaginator
    {
        return $this->profileTransactionHistoryQuery($customer)
            ->latest('paid_at')->latest('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    private function profileTransactionHistoryQuery(Customer $customer): Builder
    {
        return $this->profileTransactionsQuery($customer)
            ->with(['invoice:id,invoice_no,billing_name', 'expense:id,expense_no,supplier_name,paid_to', 'source', 'customer:id,name', 'receiver:id,name', 'originalPayment:id,payment_no', 'attachments.media'])
            ->withSum(['refunds as refunded_amount' => fn ($q) => $q->where('status', 'completed')], 'amount');
    }

    public function profilePaymentSummary(Customer $customer): array
    {
        return $this->profileTransactionsQuery($customer)
            ->select('currency')
            ->selectRaw('COUNT(*) as transaction_count')
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'completed' AND type IN ('payment', 'deposit') AND direction = 'credit' THEN amount ELSE 0 END), 0) as received")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'completed' AND type = 'refund' THEN amount ELSE 0 END), 0) as refunded")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'completed' AND type IN ('payment', 'deposit', 'refund', 'adjustment') THEN CASE WHEN direction = 'credit' THEN amount ELSE -amount END ELSE 0 END), 0) as net_received")
            ->groupBy('currency')->orderBy('currency')->get()
            ->map(fn ($row): array => [
                'currency' => $row->currency,
                'transaction_count' => (int) $row->transaction_count,
                'received' => (float) $row->received,
                'refunded' => (float) $row->refunded,
                'net_received' => (float) $row->net_received,
            ])->all();
    }

    public function profileExpensesQuery(Customer $customer): Builder
    {
        return Expense::query()->where('customer_id', $customer->id);
    }

    public function profileProfitSummary(Customer $customer, array $stats): array
    {
        $expenses = $this->profileExpensesQuery($customer)
            ->select('currency')
            ->selectRaw('COUNT(*) as record_count')
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' THEN total_amount ELSE 0 END), 0) as total_expense")
            ->groupBy('currency')->get();
        $income = collect($stats['financial_totals'])->keyBy('currency');
        $costs = $expenses->keyBy('currency');
        $currencies = $income->keys()->merge($costs->keys())->unique()->sort()->values();

        return [
            'expense_count' => (int) $expenses->sum('record_count'),
            'totals' => $currencies->map(function (string $currency) use ($income, $costs): array {
                $totalIncome = round((float) ($income->get($currency)['total_spent'] ?? 0), 2);
                $totalExpense = round((float) ($costs->get($currency)?->total_expense ?? 0), 2);

                return [
                    'currency' => $currency,
                    'total_income' => $totalIncome,
                    'total_expense' => $totalExpense,
                    'profit' => round($totalIncome - $totalExpense, 2),
                ];
            })->all(),
        ];
    }

    public function profileFinance(Customer $customer, array $filters): LengthAwarePaginator
    {
        $section = $filters['section'] ?? 'invoices';
        $query = match ($section) {
            'transactions' => $this->profileTransactionHistoryQuery($customer),
            'expenses' => $this->profileExpensesQuery($customer)->with(['source', 'billedItem.invoice:id,invoice_no,status', 'supplier:id,supplier_no,name,type', 'items.category:id,name,is_other']),
            default => $this->profileInvoicesQuery($customer, $this->profileOrdersQuery($customer))->with('source'),
        };
        $dateColumn = match ($section) {
            'transactions' => 'paid_at',
            'expenses' => 'expense_date',
            default => 'issue_date',
        };
        $searchColumns = match ($section) {
            'transactions' => ['payment_no', 'reference_no', 'note', 'method_info'],
            'expenses' => ['expense_no', 'supplier_name', 'paid_to', 'reference_no'],
            default => ['invoice_no', 'reference_no'],
        };
        $search = trim((string) ($filters['search'] ?? ''));
        if ($search !== '') {
            $query->where(function (Builder $query) use ($searchColumns, $search): void {
                foreach ($searchColumns as $index => $column) {
                    $query->{$index === 0 ? 'where' : 'orWhere'}($column, 'like', "%{$search}%");
                }
            });
        }

        if ($status = $filters['status'] ?? null) {
            if ($section === 'invoices') {
                $query->withListStatus($status);
            } elseif ($section === 'expenses' && in_array($status, ['unpaid', 'partial', 'paid', 'overdue'], true)) {
                $query->where('status', 'approved');
                $status === 'overdue'
                    ? $query->where('due_amount', '>', 0.009)->where('due_date', '<', today(business_timezone())->toDateString())
                    : $query->whereIn('payment_status', $status === 'partial' ? ['partial', 'partially_paid'] : [$status]);
            } else {
                $query->where('status', $status);
            }
        }
        if ($section === 'transactions' && ! empty($filters['type'])) {
            $query->where('type', $filters['type']);
        }
        foreach (['date_from' => '>=', 'date_to' => '<='] as $filter => $operator) {
            if (empty($filters[$filter])) {
                continue;
            }
            $date = $section === 'transactions'
                ? ($filter === 'date_to'
                    ? TimezoneDateTime::endOfDay($filters[$filter])
                    : TimezoneDateTime::startOfDay($filters[$filter]))
                : $filters[$filter];
            if ($section === 'transactions') {
                $query->where(fn (Builder $dates) => $dates->where('paid_at', $operator, $date)
                    ->orWhere(fn (Builder $fallback) => $fallback->whereNull('paid_at')->where('created_at', $operator, $date)));
            } else {
                $query->where($dateColumn, $operator, $date);
            }
        }

        return $query->latest($dateColumn)->latest('id')
            ->paginate((int) ($filters['per_page'] ?? 20), ['*'], 'page', (int) ($filters['page'] ?? 1));
    }

    public function paginate(array $filters, ?User $user = null): LengthAwarePaginator
    {
        $perPage = (int) ($filters['per_page'] ?? 15);
        $perPage = $perPage > 0 ? min($perPage, 100) : 15;

        return $this->filteredQuery($filters, true, $user)
            ->with(['creator:id,name', 'assignee:id,name'])
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function filteredQuery(
        array $filters,
        bool $withOrderMetrics = false,
        ?User $user = null,
    ): Builder {
        $search = trim((string) ($filters['search'] ?? ''));
        $status = trim((string) ($filters['status'] ?? ''));
        $type = trim((string) ($filters['customer_type'] ?? ''));
        $priority = trim((string) ($filters['priority'] ?? ''));
        $assignedTo = $filters['assigned_to'] ?? null;
        $orderActivity = trim((string) ($filters['order_activity'] ?? ''));
        $quickView = trim((string) ($filters['quick_view'] ?? ''));
        $dateFrom = trim((string) ($filters['date_from'] ?? ''));
        $dateTo = trim((string) ($filters['date_to'] ?? ''));

        if ($quickView === 'inactive') {
            $status = 'inactive';
        } elseif ($quickView === 'with_orders') {
            $orderActivity = 'with';
        }
        $query = $this->visibleQuery($user);

        if (filled($assignedTo)) {
            $query->where('assigned_to', (int) $assignedTo);
        }

        if ($withOrderMetrics) {
            $query->addSelect([
                'orders_count' => $this->linkedOrderQuery()->selectRaw('COUNT(*)'),
                'last_order_at' => $this->linkedOrderQuery()->selectRaw('MAX(COALESCE(placed_at, created_at))'),
            ]);
        }

        $query->when($search !== '', function (Builder $query) use ($search): void {
            $query->where(function (Builder $searchQuery) use ($search): void {
                $searchQuery->where('name', 'like', "%{$search}%")
                    ->orWhere('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('company_name', 'like', "%{$search}%")
                    ->orWhere('customer_code', 'like', "%{$search}%");
            });
        })
            ->when($status !== '', fn (Builder $query) => $query->where('status', $status))
            ->when($type !== '', fn (Builder $query) => $query->where('customer_type', $type))
            ->when($priority !== '', fn (Builder $query) => $query->where('priority', $priority))
            ->when($dateFrom !== '', fn (Builder $query) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($dateFrom)))
            ->when($dateTo !== '', fn (Builder $query) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($dateTo)))
            ->when($quickView === 'new_this_month', function (Builder $query): void {
                $startOfMonth = now(business_timezone())->startOfMonth()->utc();

                $query->where('created_at', '>=', $startOfMonth)
                    ->where('created_at', '<', $startOfMonth->copy()->setTimezone(business_timezone())->addMonth()->utc());
            });

        if ($orderActivity === 'with') {
            $query->whereExists($this->linkedOrderQuery()->selectRaw('1')->toBase());
        } elseif ($orderActivity === 'without') {
            $query->whereNotExists($this->linkedOrderQuery()->selectRaw('1')->toBase());
        }

        return $query;
    }

    public function create(array $data, ?User $actor = null): Customer
    {
        $data = $this->normalise($data);
        $data['customer_code'] ??= UniqueIdGenerator::generate(
            table: 'customers',
            column: 'customer_code',
            prefix: 'CUS-',
            length: 6,
        );
        $data['created_by'] = $actor?->id;
        $data['updated_by'] ??= $actor?->id;

        return Customer::query()->create($data);
    }

    public function update(Customer $customer, array $data, ?User $actor = null): Customer
    {
        $data = $this->normalise($data);
        $data['updated_by'] = $actor?->id;

        $customer->fill($data)->save();

        if (array_key_exists('status', $data) && $customer->portal_user_id) {
            $customer->portalUser()->update(['status' => $data['status']]);
        }

        return $customer->refresh();
    }

    public function storeDocuments(Customer $customer, array $documents, array $titles = [], ?User $actor = null): void
    {
        foreach ($documents as $index => $document) {
            if (! $document instanceof UploadedFile) {
                continue;
            }

            $title = trim((string) ($titles[$index] ?? ''));

            $attachment = $this->attachments->storeUploadedFile(
                source: $customer,
                file: $document,
                directory: "customers/{$customer->id}/documents",
                context: [
                    'customer_id' => $customer->id,
                    'module_key' => 'customers',
                    'title' => $title ?: $document->getClientOriginalName(),
                    'status' => 'available',
                    'uploaded_by' => $actor?->id,
                ],
            );

            $this->activityTimeline->record(
                eventKey: 'customers.document_uploaded',
                subject: $customer,
                moduleKey: 'customers',
                title: 'Customer document uploaded',
                description: $attachment->media->original_name,
                userId: $actor?->id,
                group: 'documents',
                type: 'document',
                data: [
                    'attachment_id' => $attachment->id,
                    'file_name' => $attachment->media->original_name,
                    'mime_type' => $attachment->media->mime_type,
                    'size' => $attachment->media->size_bytes,
                ],
                icon: 'FileText',
                color: 'violet',
            );
        }
    }

    public function documents(Customer $customer, Builder $orders): array
    {
        $attachments = Attachment::query()
            ->with([
                'media:id,original_name,path,disk,mime_type,size_bytes,uploaded_by',
                'media.uploader:id,name',
            ])
            ->where(function (Builder $query) use ($customer, $orders): void {
                $query->where('customer_id', $customer->id)
                    ->orWhere(function (Builder $query) use ($customer): void {
                        $query->where('attachable_type', $customer->getMorphClass())
                            ->where('attachable_id', $customer->id);
                    })
                    ->orWhere(function (Builder $query) use ($orders): void {
                        $query->where('attachable_type', EcommerceOrder::MORPH_CLASS)
                            ->whereIn('attachable_id', (clone $orders)->select('id'));
                    });
            })
            ->latest()
            ->get();
        $orderNumbers = EcommerceOrder::query()
            ->whereIn('id', $attachments->where('attachable_type', EcommerceOrder::MORPH_CLASS)->pluck('attachable_id'))
            ->pluck('order_number', 'id');

        return $attachments
            ->map(static fn ($attachment): array => [
                'id' => $attachment->id,
                'media_id' => $attachment->media_id,
                'name' => $attachment->title ?: $attachment->media->original_name,
                'file_name' => $attachment->media->original_name,
                'module' => match ($attachment->attachable_type) {
                    Invoice::class => 'Invoice',
                    Expense::class => 'Expense',
                    PaymentTransaction::class => 'Payment',
                    EcommerceOrder::MORPH_CLASS => 'Order',
                    default => 'Customer',
                },
                'status' => $attachment->status,
                'expiry' => $attachment->expiry_date?->toDateString(),
                'mime_type' => $attachment->media->mime_type,
                'size' => $attachment->media->size_bytes,
                'uploaded_by' => $attachment->media->uploader?->name,
                'created_at' => $attachment->created_at?->toISOString(),
                'preview_url' => "/customers/{$customer->id}/documents/{$attachment->id}/preview",
                'download_url' => "/customers/{$customer->id}/documents/{$attachment->id}/download",
                'related_label' => match ($attachment->attachable_type) {
                    Invoice::class => 'Invoice',
                    Expense::class => 'Expense',
                    PaymentTransaction::class => 'Payment',
                    EcommerceOrder::MORPH_CLASS => $orderNumbers[$attachment->attachable_id] ?? 'Order',
                    default => null,
                },
                'related_url' => match ($attachment->attachable_type) {
                    Invoice::class => "/admin/invoices/{$attachment->attachable_id}",
                    Expense::class => "/admin/expenses/{$attachment->attachable_id}",
                    EcommerceOrder::MORPH_CLASS => "/admin/ecommerce/orders/{$attachment->attachable_id}",
                    default => null,
                },
                'order' => $attachment->attachable_type === EcommerceOrder::MORPH_CLASS ? [
                    'id' => $attachment->attachable_id,
                    'order_number' => $orderNumbers[$attachment->attachable_id] ?? null,
                ] : null,
                'source' => $attachment->attachable_type === Customer::class
                    ? 'customer_attachment'
                    : 'related_attachment',
            ])
            ->all();
    }

    public function bulkAction(array $payload, ?User $actor = null): array
    {
        $action = $payload['action'];
        $ids = array_values(array_unique($payload['selection']['ids']));
        $source = $payload['source'] ?? 'bulk';

        $processedCount = DB::transaction(function () use ($action, $ids, $payload, $actor, $source): int {
            $customers = $this->visibleQuery($actor)
                ->whereKey($ids)
                ->lockForUpdate()
                ->get();

            $count = match ($action) {
                'change_status' => $this->changeStatuses(
                    $customers,
                    (string) $payload['values']['status'],
                    $actor,
                ),
                'delete' => $customers->each(fn (Customer $customer) => $customer->delete())->count(),
                default => throw new LogicException('Unsupported customer bulk action.'),
            };

            $this->recordAction($action, $customers, $payload['values'] ?? [], $actor, $source);

            return $count;
        });

        return [
            'action' => $action,
            'processed_count' => $processedCount,
        ];
    }

    public function delete(Customer $customer, ?User $actor = null): void
    {
        $this->bulkAction([
            'action' => 'delete',
            'selection' => [
                'mode' => 'ids',
                'ids' => [$customer->getKey()],
            ],
            'values' => [],
            'source' => 'single',
        ], $actor);
    }

    private function recordAction(
        string $action,
        Collection $customers,
        array $values,
        ?User $actor,
        string $source,
    ): void {
        $isDelete = $action === 'delete';
        $isBulk = $source === 'bulk';

        $this->activityTimeline->record(
            eventKey: match (true) {
                $isDelete && $isBulk => 'customers.bulk_deleted',
                $isDelete => 'customers.deleted',
                default => 'customers.bulk_status_changed',
            },
            moduleKey: 'customers',
            title: match (true) {
                $isDelete && $isBulk => 'Customers bulk deleted',
                $isDelete => 'Customer deleted',
                default => 'Customer statuses bulk updated',
            },
            description: sprintf(
                '%d %s %s%s.',
                $customers->count(),
                $customers->count() === 1 ? 'customer was' : 'customers were',
                $isDelete ? 'deleted' : 'updated',
                $isBulk ? ' through a bulk action' : '',
            ),
            userId: $actor?->id,
            group: 'customer_management',
            type: $isDelete ? 'delete' : 'status_change',
            data: [
                'customer_ids' => $customers->modelKeys(),
                'customer_codes' => $customers->pluck('customer_code')->values()->all(),
                'count' => $customers->count(),
            ],
            oldValues: $isDelete ? null : [
                'statuses' => $customers->mapWithKeys(
                    fn (Customer $customer): array => [$customer->id => $customer->status],
                )->all(),
            ],
            newValues: $isDelete ? null : ['status' => $values['status']],
            severity: $isDelete ? ActivityTimeline::SEVERITY_WARNING : ActivityTimeline::SEVERITY_INFO,
        );
    }

    private function changeStatuses(Collection $customers, string $status, ?User $actor): int
    {
        $count = $this->visibleQuery($actor)
            ->whereKey($customers->modelKeys())
            ->update([
                'status' => $status,
                'updated_by' => $actor?->id,
                'updated_at' => now(),
            ]);

        $portalUserIds = $customers->pluck('portal_user_id')->filter()->all();
        if ($portalUserIds !== []) {
            User::query()->whereKey($portalUserIds)->update([
                'status' => $status,
                'updated_at' => now(),
            ]);
        }

        return $count;
    }

    private function normalise(array $data): array
    {
        foreach (['present_country_id', 'permanent_country_id'] as $field) {
            if (array_key_exists($field, $data) && $data[$field] === '') {
                $data[$field] = null;
            }
        }

        $composedName = trim(implode(' ', array_filter([
            $data['first_name'] ?? null,
            $data['last_name'] ?? null,
        ])));

        if (($data['customer_type'] ?? null) === 'company') {
            $data['name'] = $data['company_name'] ?? $data['name'] ?? '';
        } elseif ($composedName !== '') {
            $data['name'] = $composedName;
        }

        if (array_key_exists('name', $data) && empty($data['name'])) {
            $data['name'] = $data['company_name'] ?? $data['contact_person'] ?? 'Unknown';
        }

        return $data;
    }

    public function visibleQuery(?User $user): Builder
    {
        $query = Customer::query();

        if (! $user || $user->isSuperAdmin() || $user->hasPermission('customers-view-all')) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($user): void {
            $query->where('assigned_to', $user->id)
                ->orWhere('created_by', $user->id);
        });
    }

    public function canView(Customer $customer, ?User $user): bool
    {
        if (! $user) {
            return false;
        }

        if ($user->isSuperAdmin() || $user->hasPermission('customers-view-all')) {
            return true;
        }

        return (int) $customer->assigned_to === (int) $user->id
            || (int) $customer->created_by === (int) $user->id;
    }

    private function distinctValues(string $column, ?User $user = null): array
    {
        return $this->visibleQuery($user)
            ->whereNotNull($column)
            ->where($column, '!=', '')
            ->distinct()
            ->orderBy($column)
            ->pluck($column)
            ->values()
            ->all();
    }

    private function linkedOrderQuery(): Builder
    {
        return EcommerceOrder::query()->whereColumn('ecommerce_orders.customer_id', 'customers.id');
    }
}
