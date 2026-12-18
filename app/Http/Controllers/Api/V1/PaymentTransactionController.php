<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\PaymentTransactionBulkActionRequest;
use App\Http\Requests\Admin\RefundPaymentRequest;
use App\Http\Requests\Admin\StorePaymentTransactionRequest;
use App\Http\Resources\Admin\PaymentTransactionResource;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Services\DocumentCurrencyService;
use App\Services\Invoice\InvoiceManager;
use App\Services\Payment\PaymentReceiptService;
use App\Services\Payment\PaymentTransactionManager;
use App\Services\PaymentRefundService;
use App\Support\TimezoneDateTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class PaymentTransactionController extends Controller
{
    private const RELATIONS = [
        'invoice:id,invoice_no,billing_name,billing_email,billing_phone,total,paid_amount,due_amount,currency,payment_status',
        'expense:id,expense_no,paid_to,supplier_name,total_amount,paid_amount,due_amount,currency,payment_status',
        'expense.items.category:id,name',
        'source',
        'customer:id,name,email,phone',
        'receiver:id,name',
        'originalPayment:id,payment_no,amount,currency,method,paid_at',
    ];

    public function __construct(
        private readonly InvoiceManager $invoiceManager,
        private readonly PaymentRefundService $refunds,
        private readonly PaymentTransactionManager $paymentTransactions,
        private readonly PaymentReceiptService $receipts,
        private readonly DocumentCurrencyService $documentCurrencies,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'type' => ['nullable', Rule::in(['payment', 'refund', 'deposit', 'adjustment', 'expense_payment'])],
            'method' => ['nullable', 'string', 'max:50'],
            'status' => ['nullable', Rule::in(['pending', 'completed', 'failed', 'cancelled', 'refunded'])],
            'received_by' => ['nullable', 'integer'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $refundOnlyAccess = ! $request->user()->hasPermission('transactions');
        if ($refundOnlyAccess) {
            $filters['type'] = 'refund';
        }

        $payments = PaymentTransaction::query()
            ->with(self::RELATIONS)
            ->withSum([
                'refunds as refunded_amount' => fn ($query) => $query->where('status', 'completed'),
            ], 'amount')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('payment_no', 'like', "%{$search}%")
                        ->orWhere('note', 'like', "%{$search}%")
                        ->orWhere('method_info', 'like', "%{$search}%")
                        ->orWhere('reference_no', 'like', "%{$search}%")
                        ->orWhereHas('originalPayment', fn ($query) => $query->where('payment_no', 'like', "%{$search}%"))
                        ->orWhereHas('invoice', fn ($query) => $query->where('invoice_no', 'like', "%{$search}%"))
                        ->orWhereHasMorph('source', [EcommerceOrder::class], fn ($query) => $query->where('order_number', 'like', "%{$search}%"))
                        ->orWhereHas('customer', fn ($query) => $query->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($filters['type'] ?? null, fn ($query, string $type) => $query->where('type', $type))
            ->when($filters['method'] ?? null, fn ($query, string $method) => $query->where('method', $method))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->when($filters['received_by'] ?? null, fn ($query, int $userId) => $query->where('received_by', $userId))
            ->when($filters['date_from'] ?? null, fn ($query, string $date) => $query->where('paid_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn ($query, string $date) => $query->where('paid_at', '<=', TimezoneDateTime::endOfDay($date)))
            ->latest('id')
            ->paginate((int) ($filters['per_page'] ?? 15));

        return response()->json([
            'success' => true,
            'message' => 'Payment transactions loaded successfully.',
            'data' => PaymentTransactionResource::collection($payments->items()),
            'stats' => $this->statsData($refundOnlyAccess ? 'refund' : null),
            'receivers' => $this->receiversData($refundOnlyAccess ? 'refund' : null),
            'meta' => [
                'current_page' => $payments->currentPage(),
                'last_page' => $payments->lastPage(),
                'total' => $payments->total(),
                'from' => $payments->firstItem(),
                'to' => $payments->lastItem(),
            ],
        ]);
    }

    public function stats(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Payment transaction stats loaded successfully.',
            'data' => $this->statsData(),
            'receivers' => $this->receiversData(),
        ]);
    }

    public function show(Request $request, PaymentTransaction $paymentTransaction): JsonResponse
    {
        $this->ensureTransactionAccess($request, $paymentTransaction);
        $paymentTransaction->load(self::RELATIONS)->loadSum([
            'refunds as refunded_amount' => fn ($query) => $query->where('status', 'completed'),
        ], 'amount');

        return response()->json([
            'success' => true,
            'message' => 'Payment transaction loaded successfully.',
            'data' => new PaymentTransactionResource($paymentTransaction),
        ]);
    }

    public function store(StorePaymentTransactionRequest $request): JsonResponse
    {
        $payment = DB::transaction(function () use ($request) {
            $data = $request->validated();
            $invoice = $this->resolveInvoice($data);
            if ($invoice) {
                $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);
                $data = $this->documentCurrencies->preparePayment($invoice, $data);
            } elseif (! empty($data['payment_currency'])) {
                throw ValidationException::withMessages(['payment_currency' => 'Select an invoice to collect payment in its currency.']);
            }

            if ($invoice && in_array($invoice->status, ['cancelled', 'void'], true)) {
                throw ValidationException::withMessages([
                    'invoice_id' => 'A cancelled or void invoice cannot receive payments.',
                ]);
            }

            if ($invoice && ($data['type'] ?? 'payment') === 'payment' && (float) $data['amount'] > (float) $invoice->due_amount) {
                throw ValidationException::withMessages([
                    'amount' => 'Payment amount cannot be greater than the invoice due amount.',
                ]);
            }

            if ($invoice) {
                $payment = $this->invoiceManager->recordPayment($invoice, [
                    ...$data,
                    'received_by' => $request->user()?->id,
                    'status' => $data['status'] ?? 'completed',
                    'paid_at' => $data['paid_at'] ?? now(),
                ]);
            } else {
                throw ValidationException::withMessages([
                    'invoice_id' => 'An invoice or order is required to collect this payment.',
                ]);
            }

            return $payment->load(self::RELATIONS);
        });

        return response()->json([
            'success' => true,
            'message' => 'Payment collected successfully.',
            'data' => new PaymentTransactionResource($payment),
        ], 201);
    }

    public function void(Request $request, PaymentTransaction $paymentTransaction): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $payment = $this->paymentTransactions->void($paymentTransaction, $data['reason'], $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Payment cancelled successfully.',
            'data' => new PaymentTransactionResource($payment->load(self::RELATIONS)),
        ]);
    }

    public function bulkAction(PaymentTransactionBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $permission = $payload['action'] === 'delete' ? 'transactions-delete' : 'transactions-void';
        abort_unless((bool) $request->user()?->hasPermission($permission), 403);

        $result = $this->paymentTransactions->bulkAction($payload, $request->user()?->id);
        $noun = $result['processed_count'] === 1 ? 'transaction' : 'transactions';
        $message = $payload['action'] === 'delete'
            ? "{$result['processed_count']} cancelled {$noun} deleted permanently."
            : "{$result['processed_count']} {$noun} cancelled.";

        if ($result['skipped_count'] > 0) {
            $message .= " {$result['skipped_count']} ineligible transaction(s) skipped.";
        }

        return response()->json(['success' => true, 'message' => $message, 'data' => $result]);
    }

    public function destroy(PaymentTransaction $paymentTransaction): JsonResponse
    {
        $this->paymentTransactions->deleteCancelled($paymentTransaction);

        return response()->json([
            'success' => true,
            'message' => 'Cancelled transaction deleted permanently.',
            'data' => null,
        ]);
    }

    public function refund(
        RefundPaymentRequest $request,
        PaymentTransaction $paymentTransaction
    ): JsonResponse {
        $refund = $this->refunds->refund(
            $paymentTransaction,
            $request->validated(),
            $request->user()?->id,
        );
        $refund->load(self::RELATIONS);

        return response()->json([
            'success' => true,
            'message' => 'Refund processed successfully.',
            'data' => new PaymentTransactionResource($refund),
        ], 201);
    }

    public function receipt(Request $request, PaymentTransaction $paymentTransaction)
    {
        $this->ensureTransactionAccess($request, $paymentTransaction);
        $paymentTransaction->load(self::RELATIONS);

        return $this->receipts->inline($paymentTransaction);
    }

    public function downloadReceipt(Request $request, PaymentTransaction $paymentTransaction)
    {
        $this->ensureTransactionAccess($request, $paymentTransaction);
        $paymentTransaction->load(self::RELATIONS);

        return $this->receipts->download($paymentTransaction);
    }

    private function resolveInvoice(array $data): ?Invoice
    {
        if (! empty($data['invoice_id'])) {
            return Invoice::query()->findOrFail($data['invoice_id']);
        }

        if (empty($data['source_id']) || ($data['source_type'] ?? null) !== EcommerceOrder::MORPH_CLASS) {
            return null;
        }

        return Invoice::query()
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->where('source_id', $data['source_id'])
            ->whereNotIn('status', ['cancelled', 'void'])
            ->latest('issue_date')
            ->latest()
            ->first();
    }

    private function statsData(?string $onlyType = null): array
    {
        $types = ['payment', 'deposit', 'expense_payment', 'refund', 'adjustment'];
        if ($onlyType) {
            $types = array_values(array_intersect($types, [$onlyType]));
        }
        $rows = PaymentTransaction::query()
            ->whereIn('type', $types)
            ->selectRaw('type, COUNT(*) as total_count')
            ->selectRaw("SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count")
            ->selectRaw("SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_count")
            ->groupBy('type')
            ->get()
            ->keyBy('type');

        return [
            'types' => collect($types)->mapWithKeys(function (string $type) use ($rows): array {
                $row = $rows->get($type);

                return [$type => [
                    'total_count' => (int) ($row?->total_count ?? 0),
                    'completed_count' => (int) ($row?->completed_count ?? 0),
                    'cancelled_count' => (int) ($row?->cancelled_count ?? 0),
                ]];
            })->all(),
        ];
    }

    private function receiversData(?string $onlyType = null): array
    {
        $paymentIds = PaymentTransaction::query()
            ->whereNotNull('received_by')
            ->when($onlyType, fn ($query, string $type) => $query->where('type', $type))
            ->distinct()
            ->pluck('received_by');

        return User::query()
            ->whereIn('id', $paymentIds)
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (User $user) => ['value' => (string) $user->id, 'label' => $user->name])
            ->all();
    }

    private function ensureTransactionAccess(Request $request, PaymentTransaction $payment): void
    {
        if ($request->user()->hasPermission('transactions') || $payment->type === 'refund') {
            return;
        }

        abort(403, 'You do not have permission to access this transaction.');
    }
}
