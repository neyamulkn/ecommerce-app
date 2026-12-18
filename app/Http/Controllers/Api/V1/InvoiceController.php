<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\IndexInvoiceRequest;
use App\Http\Requests\Admin\InvoiceBulkActionRequest;
use App\Http\Requests\Admin\StoreInvoiceRequest;
use App\Http\Resources\Admin\InvoiceResource;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Services\AttachmentRegistryService;
use App\Services\CurrencyService;
use App\Services\DocumentCurrencyService;
use App\Services\Expense\ExpenseBillingService;
use App\Services\FinanceSettingsService;
use App\Services\Invoice\InvoiceManager;
use App\Services\Invoice\InvoiceSourceResolver;
use App\Services\Invoice\InvoiceTotalsCalculator;
use App\Services\InvoiceExpenseSummaryService;
use App\Services\Payment\PaymentTransactionManager;
use App\Services\Proposal\ProposalItemCatalogService;
use App\Support\TimezoneDateTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Spatie\LaravelPdf\Facades\Pdf;

class InvoiceController extends Controller
{
    private const DETAIL_RELATIONS = [
        'source',
        'customer',
        'creator:id,name',
        'issuedBy:id,name',
        'items',
        'payments.causer:id,name',
        'payments.customer:id,name',
        'payments.source',
        'payments.originalPayment:id,payment_no',
        'payments.refunds:id,original_payment_id,type,status,amount',
        'payments.attachments.media',
        'attachments.media',
    ];

    public function __construct(
        private readonly InvoiceManager $invoiceManager,
        private readonly InvoiceSourceResolver $sourceResolver,
        private readonly InvoiceTotalsCalculator $totalsCalculator,
        private readonly CurrencyService $currencies,
        private readonly DocumentCurrencyService $documentCurrencies,
        private readonly FinanceSettingsService $financeSettings,
        private readonly AttachmentRegistryService $attachments,
        private readonly PaymentTransactionManager $paymentTransactions,
        private readonly ProposalItemCatalogService $itemCatalog,
        private readonly ExpenseBillingService $expenseBilling,
    ) {}

    public function index(IndexInvoiceRequest $request): JsonResponse
    {
        $filters = $request->validated();
        $includeSummary = (bool) ($filters['include_summary'] ?? true);
        $visibleInvoices = Invoice::query()->visibleTo($request->user());

        $invoices = (clone $visibleInvoices)
            ->with(['source', 'creator:id,name'])
            ->withCount('payments')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('invoice_no', 'like', "%{$search}%")
                        ->orWhere('billing_name', 'like', "%{$search}%")
                        ->orWhere('billing_email', 'like', "%{$search}%")
                        ->orWhere('billing_phone', 'like', "%{$search}%")
                        ->orWhereHasMorph('source', [EcommerceOrder::class], fn ($query) => $query->where('order_number', 'like', "%{$search}%"));
                });
            })
            ->when($filters['invoice_no'] ?? null, fn ($query, string $invoiceNo) => $query->where('invoice_no', 'like', "%{$invoiceNo}%"))
            ->when($filters['order_number'] ?? null, fn ($query, string $orderNumber) => $query
                ->whereHasMorph('source', [EcommerceOrder::class], fn ($query) => $query->where('order_number', 'like', "%{$orderNumber}%")))
            ->when($filters['customer_name'] ?? null, fn ($query, string $customerName) => $query->where('billing_name', 'like', "%{$customerName}%"))
            ->when($filters['customer_phone'] ?? null, fn ($query, string $customerPhone) => $query->where('billing_phone', 'like', "%{$customerPhone}%"))
            ->when($filters['source_type'] ?? null, function ($query, string $type): void {
                $type === 'walk_in'
                    ? $query->whereNull('source_type')
                    : $query->where('source_type', $type);
            })
            ->when($filters['module_key'] ?? null, fn ($query, string $module) => $query->where('module_key', $module))
            ->when($filters['payment_status'] ?? null, fn ($query, string $status) => $query->withListStatus($status))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->withListStatus($status))
            ->when($filters['date_from'] ?? $filters['issue_date_from'] ?? null, fn ($query, string $date) => $query->where('issue_date', '>=', $date))
            ->when($filters['date_to'] ?? $filters['issue_date_to'] ?? null, fn ($query, string $date) => $query->where('issue_date', '<=', $date))
            ->when($filters['due_date'] ?? null, fn ($query, string $date) => $query->where('due_date', $date))
            ->when($filters['due_date_from'] ?? null, fn ($query, string $date) => $query->where('due_date', '>=', $date))
            ->when($filters['due_date_to'] ?? null, fn ($query, string $date) => $query->where('due_date', '<=', $date))
            ->when($filters['payment_date'] ?? null, function ($query, string $date): void {
                $start = TimezoneDateTime::startOfDay($date);
                $query->whereHas('payments', fn ($payments) => $payments
                    ->where('status', 'completed')
                    ->where('type', 'payment')
                    ->where('paid_at', '>=', $start)
                    ->where('paid_at', '<=', TimezoneDateTime::endOfDay($date)));
            })
            ->when($filters['created_by'] ?? null, function ($query, string $createdBy): void {
                if (is_numeric($createdBy)) {
                    $query->where('created_by', (int) $createdBy);

                    return;
                }

                $query->whereHas('creator', fn ($query) => $query->where('name', 'like', "%{$createdBy}%"));
            })
            ->latest('issue_date')
            ->latest()
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15));

        return response()->json([
            'success' => true,
            'message' => 'Invoices loaded successfully.',
            'data' => InvoiceResource::collection($invoices->items()),
            ...($includeSummary ? [
                'stats' => $this->statsData($request->user()),
                'creators' => $this->creatorsData($request->user()),
            ] : []),
            'meta' => [
                'current_page' => $invoices->currentPage(),
                'last_page' => $invoices->lastPage(),
                'total' => $invoices->total(),
                'from' => $invoices->firstItem(),
                'to' => $invoices->lastItem(),
            ],
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Invoice stats loaded successfully.',
            'data' => $this->statsData($request->user()),
        ]);
    }

    public function show(Invoice $invoice): JsonResponse
    {
        $this->ensureAccess($invoice);
        $invoice->load(self::DETAIL_RELATIONS);
        if (auth()->user()?->hasPermission('expenses')) {
            $invoice->setAttribute('expense_summary', app(InvoiceExpenseSummaryService::class)->forInvoice($invoice));
        }

        return response()->json([
            'success' => true,
            'message' => 'Invoice loaded successfully.',
            'data' => new InvoiceResource($invoice),
        ]);
    }

    public function pdf(Invoice $invoice)
    {
        $this->ensureAccess($invoice);
        $invoice->load(self::DETAIL_RELATIONS);

        return Pdf::view('pdf.invoice', ['invoice' => $invoice])
            ->driver('dompdf')
            ->name($invoice->invoice_no.'.pdf');
    }

    public function downloadPdf(Invoice $invoice)
    {
        $this->ensureAccess($invoice);
        $invoice->load(self::DETAIL_RELATIONS);

        return Pdf::view('pdf.invoice', ['invoice' => $invoice])
            ->driver('dompdf')
            ->download($invoice->invoice_no.'.pdf');
    }

    public function prefill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'source_type' => ['required', 'string', 'max:50'],
            'source_id' => ['nullable', 'integer'],
        ]);

        $resolved = $this->sourceResolver->resolve($data['source_type'], $data['source_id'] ?? null, $request->user());

        return response()->json([
            'success' => true,
            'message' => 'Invoice source loaded successfully.',
            'data' => $resolved,
        ]);
    }

    public function options(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Invoice options loaded successfully.',
            'data' => [
                'catalog_providers' => $this->itemCatalog->availableProviders(),
                'form_defaults' => $this->invoiceManager->formDefaults(),
            ],
        ]);
    }

    public function catalogItems(Request $request): JsonResponse
    {
        $data = $request->validate([
            'module_key' => ['required', 'string', 'max:100'],
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => ['nullable', 'integer'],
            'limit' => ['nullable', 'integer', 'min:5', 'max:50'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Invoice catalog items loaded successfully.',
            'data' => $this->itemCatalog->options(
                $data['module_key'],
                $data['search'] ?? null,
                $data['selected_id'] ?? null,
                (int) ($data['limit'] ?? 30),
            ),
        ]);
    }

    public function store(StoreInvoiceRequest $request): JsonResponse
    {
        $invoice = DB::transaction(function () use ($request) {
            $data = $this->documentCurrencies->prepare($request->validated());
            $this->expenseBilling->validateInvoiceItems(null, $data);
            $resolved = $data['source_type'] === 'walk_in'
                ? ['customer_id' => null, 'module_key' => null, 'source_type' => null, 'source_id' => null, 'currency' => null]
                : $this->sourceResolver->resolve($data['source_type'], $data['source_id'] ?? null, $request->user());

            if ($resolved['customer_id'] && (int) $resolved['customer_id'] !== (int) $data['customer_id']) {
                throw ValidationException::withMessages([
                    'customer_id' => 'The selected customer does not match the invoice source.',
                ]);
            }

            $totals = $this->totalsCalculator->calculate(
                items: $data['items'],
                discountType: $data['discount_type'],
                discountValue: (float) $data['discount_value'],
                taxType: $data['tax_type'],
                taxValue: (float) $data['tax_value'],
                additionalCharge: (float) ($data['additional_charge'] ?? 0),
                roundOff: (float) ($data['round_off'] ?? 0),
            );

            $invoice = Invoice::query()->create([
                'invoice_no' => $this->invoiceManager->nextInvoiceNo(),
                'source_type' => $resolved['source_type'],
                'source_id' => $resolved['source_id'],
                'module_key' => $resolved['module_key'],
                'customer_id' => $data['customer_id'],
                'billing_name' => $data['billing_name'],
                'billing_email' => $data['billing_email'] ?? null,
                'billing_phone' => $data['billing_phone'] ?? null,
                'billing_address' => $data['billing_address'] ?? null,
                'reference_no' => $data['reference_no'] ?? null,
                'currency' => $data['currency'],
                'currency_snapshot' => $data['currency_snapshot'],
                'subtotal' => $totals['subtotal'],
                'discount_type' => $data['discount_type'],
                'discount_value' => $data['discount_value'],
                'discount' => $totals['discount_amount'],
                'tax_type' => $data['tax_type'],
                'tax_value' => $data['tax_value'],
                'tax' => $totals['tax_amount'],
                'service_fee' => 0,
                'additional_charge' => $data['additional_charge'] ?? 0,
                'round_off' => $data['round_off'] ?? 0,
                'total' => $totals['total'],
                'paid_amount' => 0,
                'due_amount' => $totals['total'],
                'status' => 'draft',
                'payment_status' => 'unpaid',
                'issue_date' => $data['invoice_date'],
                'due_date' => $data['due_date'] ?? null,
                'created_by' => $request->user()?->id,
                'customer_note' => $data['customer_note'] ?? null,
                'internal_note' => $data['internal_note'] ?? null,
                'terms' => $data['terms'] ?? null,
            ]);

            $this->financeSettings->storeDocumentTermsAsDefaultIfEmpty('invoice', $invoice->terms);
            $this->replaceItems($invoice, $totals['items']);
            $this->storeAttachments($invoice, $request, $request->user()?->id);

            if ($data['action'] === 'issue') {
                $invoice = $this->invoiceManager->markSent($invoice, $request->user()?->id);
            }

            if ($request->boolean('receive_payment')) {
                $invoice = $this->receivePayment($invoice, $data['payment'], $request->user()?->id);
            }

            return $invoice;
        });

        return response()->json([
            'success' => true,
            'message' => 'Invoice created successfully.',
            'data' => new InvoiceResource($invoice->load(self::DETAIL_RELATIONS)),
        ], 201);
    }

    public function update(StoreInvoiceRequest $request, Invoice $invoice): JsonResponse
    {
        $this->ensureAccess($invoice);
        $invoice = DB::transaction(function () use ($request, $invoice) {
            $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);

            if (in_array($invoice->status, ['cancelled', 'void'], true)) {
                throw ValidationException::withMessages([
                    'status' => 'A cancelled or void invoice cannot be edited.',
                ]);
            }

            if ($invoice->status !== 'draft' && $invoice->payments()->where('status', 'completed')->exists()) {
                throw ValidationException::withMessages([
                    'status' => 'This invoice already has payments recorded; financial details can no longer be edited. Only notes, due date and attachments may be updated.',
                ]);
            }

            $data = $this->documentCurrencies->prepare($request->validated(), $invoice);
            $this->expenseBilling->validateInvoiceItems($invoice, $data);
            $resolved = $data['source_type'] === 'walk_in'
                ? ['customer_id' => null, 'module_key' => null, 'source_type' => null, 'source_id' => null, 'currency' => null]
                : $this->sourceResolver->resolve($data['source_type'], $data['source_id'] ?? null, $request->user());

            if ($resolved['customer_id'] && (int) $resolved['customer_id'] !== (int) $data['customer_id']) {
                throw ValidationException::withMessages([
                    'customer_id' => 'The selected customer does not match the invoice source.',
                ]);
            }

            $totals = $this->totalsCalculator->calculate(
                items: $data['items'],
                discountType: $data['discount_type'],
                discountValue: (float) $data['discount_value'],
                taxType: $data['tax_type'],
                taxValue: (float) $data['tax_value'],
                additionalCharge: (float) ($data['additional_charge'] ?? 0),
                roundOff: (float) ($data['round_off'] ?? 0),
            );

            $invoice->forceFill([
                'source_type' => $resolved['source_type'],
                'source_id' => $resolved['source_id'],
                'module_key' => $resolved['module_key'],
                'customer_id' => $data['customer_id'],
                'billing_name' => $data['billing_name'],
                'billing_email' => $data['billing_email'] ?? null,
                'billing_phone' => $data['billing_phone'] ?? null,
                'billing_address' => $data['billing_address'] ?? null,
                'reference_no' => $data['reference_no'] ?? null,
                'currency' => $data['currency'],
                'currency_snapshot' => $data['currency_snapshot'],
                'subtotal' => $totals['subtotal'],
                'discount_type' => $data['discount_type'],
                'discount_value' => $data['discount_value'],
                'discount' => $totals['discount_amount'],
                'tax_type' => $data['tax_type'],
                'tax_value' => $data['tax_value'],
                'tax' => $totals['tax_amount'],
                'additional_charge' => $data['additional_charge'] ?? 0,
                'round_off' => $data['round_off'] ?? 0,
                'total' => $totals['total'],
                'due_amount' => max(0, round($totals['total'] - (float) $invoice->paid_amount, 2)),
                'issue_date' => $data['invoice_date'],
                'due_date' => $data['due_date'] ?? null,
                'customer_note' => $data['customer_note'] ?? null,
                'internal_note' => $data['internal_note'] ?? null,
                'terms' => $data['terms'] ?? null,
            ])->save();

            $this->replaceItems($invoice, $totals['items']);
            $this->storeAttachments($invoice, $request, $request->user()?->id);

            if ($data['action'] === 'issue' && $invoice->status === 'draft') {
                $invoice = $this->invoiceManager->markSent($invoice, $request->user()?->id);
            }

            if ($request->boolean('receive_payment')) {
                $invoice = $this->receivePayment($invoice, $data['payment'], $request->user()?->id);
            }

            return $invoice;
        });

        return response()->json([
            'success' => true,
            'message' => 'Invoice updated successfully.',
            'data' => new InvoiceResource($invoice->load(self::DETAIL_RELATIONS)),
        ]);
    }

    public function markSent(Invoice $invoice): JsonResponse
    {
        $this->ensureAccess($invoice);
        $invoice = $this->invoiceManager->markSent($invoice, request()->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Invoice marked as sent successfully.',
            'data' => new InvoiceResource($invoice->load(self::DETAIL_RELATIONS)),
        ]);
    }

    public function cancel(Invoice $invoice): JsonResponse
    {
        $this->ensureAccess($invoice);
        $invoice = $this->paymentTransactions->cancelInvoice(
            $invoice,
            'cancelled',
            request()->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Invoice cancelled successfully.',
            'data' => new InvoiceResource($invoice),
        ]);
    }

    public function void(Invoice $invoice): JsonResponse
    {
        $this->ensureAccess($invoice);
        $invoice = $this->paymentTransactions->cancelInvoice(
            $invoice,
            'void',
            request()->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Invoice voided successfully.',
            'data' => new InvoiceResource($invoice),
        ]);
    }

    public function destroy(Invoice $invoice): JsonResponse
    {
        $this->ensureAccess($invoice);
        DB::transaction(fn () => $this->invoiceManager->deleteWhenEligible($invoice));

        return response()->json([
            'success' => true,
            'message' => 'Invoice deleted successfully.',
        ]);
    }

    public function bulkAction(InvoiceBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $visibleIds = Invoice::query()
            ->visibleTo($request->user())
            ->whereKey($payload['selection']['ids'])
            ->pluck('id')
            ->all();
        abort_unless(count($visibleIds) === count($payload['selection']['ids']), 404);
        $payload['selection']['ids'] = $visibleIds;

        $result = $this->invoiceManager->bulkAction($payload);
        $noun = $result['processed_count'] === 1 ? 'invoice' : 'invoices';
        $message = "{$result['processed_count']} {$noun} deleted.";

        if ($result['skipped_count'] > 0) {
            $message .= " {$result['skipped_count']} ineligible selected record(s) skipped.";
        }

        return response()->json(['success' => true, 'message' => $message, 'data' => $result]);
    }

    private function replaceItems(Invoice $invoice, array $items): void
    {
        $invoice->items()->delete();
        $now = now();
        $rows = collect(array_values($items))->map(function (array $item, int $index) use ($invoice, $now): array {
            return [
                'invoice_id' => $invoice->id,
                'expense_id' => $item['expense_id'] ?? null,
                'module_key' => $this->itemCatalog->moduleKeyForSourceType($item['source_type'] ?? null) ?? $invoice->module_key,
                'title' => $item['title'],
                'description' => $item['description'] ?? null,
                'quantity' => $item['quantity'],
                'unit_price' => $item['unit_price'],
                'discount_type' => $item['discount_type'],
                'discount_value' => $item['discount_value'],
                'discount' => $item['discount_amount'],
                'tax' => $item['tax_amount'],
                'service_fee' => 0,
                'total' => $item['total'],
                'sort_order' => $index,
                'meta' => json_encode([
                    'unit' => trim((string) ($item['unit'] ?? 'Item')) ?: 'Item',
                    'catalog_source_type' => $item['source_type'] ?? null,
                    'catalog_source_id' => $item['source_id'] ?? null,
                ], JSON_THROW_ON_ERROR),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        })->all();

        $invoice->items()->insert($rows);
    }

    private function storeAttachments(Invoice $invoice, Request $request, ?int $userId): void
    {
        if (! $request->hasFile('attachments')) {
            return;
        }

        foreach ($request->file('attachments') as $file) {
            $this->attachments->storeUploadedFile(
                source: $invoice,
                file: $file,
                directory: 'invoices/'.$invoice->id,
                context: [
                    'customer_id' => $invoice->customer_id,
                    'module_key' => $invoice->module_key,
                    'title' => $file->getClientOriginalName(),
                    'status' => 'available',
                    'uploaded_by' => $userId,
                ],
            );
        }
    }

    private function receivePayment(Invoice $invoice, array $payment, ?int $userId): Invoice
    {
        $this->invoiceManager->recordPayment($invoice, [
            'amount' => (float) $payment['amount'],
            'currency' => $invoice->currency,
            'method' => $payment['method'],
            'method_info' => $payment['method_info'] ?? data_get($payment, 'meta.payment_details.method_info'),
            'reference_no' => $payment['reference_no'] ?? null,
            'paid_at' => $payment['date'],
            'received_by' => $userId,
            'note' => $payment['note'] ?? null,
            'meta' => $payment['meta'] ?? null,
        ]);

        return $invoice->refresh();
    }

    private function statsData(User $user): array
    {
        $visibleInvoices = Invoice::query()->visibleTo($user);
        $today = now(business_timezone())->startOfDay();
        $tomorrow = $today->copy()->addDay();
        $stats = (clone $visibleInvoices)
            ->selectRaw('COUNT(*) as total_invoices')
            ->selectRaw("SUM(CASE WHEN status NOT IN ('cancelled', 'void') AND due_amount <= 0.009 THEN 1 ELSE 0 END) as paid")
            ->selectRaw("SUM(CASE WHEN status NOT IN ('cancelled', 'void') AND paid_amount > 0.009 AND due_amount > 0.009 THEN 1 ELSE 0 END) as partial")
            ->selectRaw("SUM(CASE WHEN status NOT IN ('cancelled', 'void') AND paid_amount <= 0.009 AND due_amount > 0.009 THEN 1 ELSE 0 END) as unpaid")
            ->selectRaw("SUM(CASE WHEN status NOT IN ('cancelled', 'void') AND due_amount > 0.009 AND due_date < ? THEN 1 ELSE 0 END) as overdue", [$today->toDateString()])
            ->first();

        $receivedToday = PaymentTransaction::query()
            ->whereHas('invoice', fn ($query) => $query->visibleTo($user))
            ->where('status', 'completed')
            ->where('type', 'payment')
            ->where('paid_at', '>=', $today)
            ->where('paid_at', '<', $tomorrow)
            ->sum('amount');

        $receivableStats = (clone $visibleInvoices)
            ->whereNotIn('status', ['cancelled', 'void'])
            ->selectRaw('COALESCE(SUM(total), 0) as invoiced_amount')
            ->selectRaw('COALESCE(SUM(paid_amount), 0) as paid_amount')
            ->selectRaw('COALESCE(SUM(due_amount), 0) as total_receivable')
            ->selectRaw("COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total ELSE 0 END), 0) as revenue")
            ->selectRaw('COALESCE(SUM(CASE WHEN due_amount > 0.009 AND due_date = ? THEN 1 ELSE 0 END), 0) as due_today_count', [$today->toDateString()])
            ->selectRaw('COALESCE(SUM(CASE WHEN due_amount > 0.009 AND due_date < ? THEN 1 ELSE 0 END), 0) as overdue_count', [$today->toDateString()])
            ->selectRaw('COALESCE(SUM(CASE WHEN due_amount > 0.009 AND due_date < ? THEN due_amount ELSE 0 END), 0) as overdue_amount', [$today->toDateString()])
            ->first();

        return [
            'today' => $today->toDateString(),
            'total_invoices' => (int) $stats->total_invoices,
            'paid' => (int) $stats->paid,
            'partial' => (int) $stats->partial,
            'unpaid' => (int) $stats->unpaid,
            'overdue' => (int) $stats->overdue,
            'overdue_invoice_count' => (int) $receivableStats->overdue_count,
            'revenue' => (float) $receivableStats->revenue,
            'invoiced_amount' => (float) $receivableStats->invoiced_amount,
            'paid_amount' => (float) $receivableStats->paid_amount,
            'total_receivable' => (float) $receivableStats->total_receivable,
            'due_today_count' => (int) $receivableStats->due_today_count,
            'overdue_amount' => (float) $receivableStats->overdue_amount,
            'received_today' => (float) $receivedToday,
        ];
    }

    private function creatorsData(User $user): array
    {
        return User::query()
            ->whereIn('id', Invoice::query()->visibleTo($user)->select('created_by')->whereNotNull('created_by')->distinct())
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (User $user) => ['value' => (string) $user->id, 'label' => $user->name])
            ->all();
    }

    private function ensureAccess(Invoice $invoice): void
    {
        abort_unless($invoice->isVisibleTo(request()->user()), 404);
    }
}
