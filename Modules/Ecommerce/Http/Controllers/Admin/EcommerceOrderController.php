<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\RefundPaymentRequest;
use App\Http\Requests\Admin\StorePaymentTransactionRequest;
use App\Http\Resources\Admin\PaymentTransactionResource;
use App\Models\Attachment;
use App\Models\PaymentMethod;
use App\Models\PaymentTransaction;
use App\Services\Payment\PaymentReceiptService;
use App\Support\MediaStorage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Http\Requests\CancelEcommerceOrderItemsRequest;
use Modules\Ecommerce\Http\Requests\CompleteEcommerceReturnRequest;
use Modules\Ecommerce\Http\Requests\QuoteAdminEcommerceOrderRequest;
use Modules\Ecommerce\Http\Requests\StoreAdminEcommerceOrderRequest;
use Modules\Ecommerce\Http\Requests\StoreEcommerceReturnRequest;
use Modules\Ecommerce\Http\Requests\StoreEcommerceShipmentRequest;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceOrderRequest;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceReturnRequest;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceShipmentRequest;
use Modules\Ecommerce\Http\Requests\VoidEcommerceOrderPaymentRequest;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Services\EcommerceAdminOrderService;
use Modules\Ecommerce\Services\EcommerceOfflinePaymentService;
use Modules\Ecommerce\Services\EcommerceOrderAssignmentService;
use Modules\Ecommerce\Services\EcommerceOrderDetailsService;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;
use Modules\Ecommerce\Services\EcommerceOrderPaymentService;
use Modules\Ecommerce\Services\EcommerceReturnService;
use Modules\Ecommerce\Services\EcommerceShipmentService;
use Symfony\Component\HttpFoundation\StreamedResponse;

class EcommerceOrderController extends Controller
{
    public function __construct(
        private readonly EcommerceAdminOrderService $adminOrders,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommerceOrderDetailsService $orderDetails,
        private readonly EcommerceOrderPaymentService $orderPayments,
        private readonly PaymentReceiptService $paymentReceipts,
        private readonly EcommerceOfflinePaymentService $offlinePayments,
        private readonly EcommerceOrderAssignmentService $assignments,
        private readonly EcommerceShipmentService $shipments,
        private readonly EcommerceReturnService $returns,
        private readonly EcommerceOrderItemCancellationService $itemCancellations,
    ) {}

    public function createOptions(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-create');
        $user = $request->user();
        $canAssign = (bool) ($user?->isSuperAdmin() || $user?->hasPermission('ecommerce-orders-assign'));

        return response()->json(['success' => true, 'data' => $this->adminOrders->options($canAssign)]);
    }

    public function customerOptions(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-create');
        $data = $request->validate(['search' => ['nullable', 'string', 'max:100']]);

        return response()->json([
            'success' => true,
            'data' => $this->adminOrders->customers(trim((string) ($data['search'] ?? ''))),
        ]);
    }

    public function productOptions(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-create');
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
        ]);

        return response()->json([
            'success' => true,
            'data' => $this->adminOrders->products(
                $request,
                trim((string) ($data['search'] ?? '')),
                isset($data['customer_id']) ? (int) $data['customer_id'] : null,
            ),
        ]);
    }

    public function quote(QuoteAdminEcommerceOrderRequest $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-create');
        if ((float) $request->validated('discount_value') > 0) {
            $this->authorizePermission($request, 'ecommerce-orders-discount');
        }

        return response()->json([
            'success' => true,
            'data' => $this->adminOrders->quote($request, $request->validated()),
        ]);
    }

    public function store(StoreAdminEcommerceOrderRequest $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-create');
        if ((float) $request->validated('discount_value') > 0) {
            $this->authorizePermission($request, 'ecommerce-orders-discount');
        }
        if ((float) $request->validated('received_amount') > 0) {
            $this->authorizePermission($request, 'ecommerce-orders-payment');
        }
        if ($request->boolean('create_confirmed')) {
            $this->authorizePermission($request, 'ecommerce-orders-edit');
        }
        if ($request->filled('assigned_to')) {
            $this->authorizePermission($request, 'ecommerce-orders-assign');
        }

        $order = $this->adminOrders->create($request, $request->validated(), $request->user()?->id);
        if ($request->filled('assigned_to')) {
            $order = $this->assignments->assign(
                $order,
                (int) $request->validated('assigned_to'),
                $request->user()?->id,
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Order created successfully.',
            'data' => $this->details($order),
        ], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $canViewAll = $this->canViewAll($request);
        $includeMeta = $request->boolean('include_meta');
        $summary = null;
        $returnsCount = 0;
        $paymentMethodOptions = collect();

        if ($includeMeta) {
            $summary = $this->visibleOrders($request, $canViewAll)
                ->selectRaw('COUNT(*) as total')
                ->selectRaw("SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END) as pending")
                ->selectRaw("SUM(CASE WHEN order_status = 'confirmed' THEN 1 ELSE 0 END) as confirmed")
                ->selectRaw("SUM(CASE WHEN order_status = 'processing' THEN 1 ELSE 0 END) as processing")
                ->selectRaw("SUM(CASE WHEN order_status = 'ready_to_ship' THEN 1 ELSE 0 END) as ready_to_ship")
                ->selectRaw("SUM(CASE WHEN order_status = 'partially_shipped' THEN 1 ELSE 0 END) as partially_shipped")
                ->selectRaw("SUM(CASE WHEN order_status = 'shipped' THEN 1 ELSE 0 END) as shipped")
                ->selectRaw("SUM(CASE WHEN order_status = 'completed' THEN 1 ELSE 0 END) as delivered")
                ->selectRaw("SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END) as cancelled")
                ->first();
            $returnsCount = $this->visibleOrders($request, $canViewAll)
                ->whereHas('returns')
                ->count();

            $usedPaymentMethodKeys = $this->visibleOrders($request, $canViewAll)
                ->whereNotNull('payment_method')
                ->where('payment_method', '!=', '')
                ->distinct()
                ->orderBy('payment_method')
                ->pluck('payment_method');
            $paymentMethodNames = PaymentMethod::query()
                ->whereIn('key', $usedPaymentMethodKeys)
                ->pluck('name', 'key');
            $paymentMethodOptions = $usedPaymentMethodKeys
                ->map(fn (string $key): array => [
                    'value' => $key,
                    'label' => $paymentMethodNames->get($key) ?: Str::headline($key),
                ])
                ->values();
        }

        $orders = $this->visibleOrders($request, $canViewAll)
            ->with([
                'activeInvoice' => fn ($query) => $query->select([
                    'invoices.id', 'invoices.source_type', 'invoices.source_id',
                    'invoices.invoice_no', 'invoices.status', 'invoices.payment_status',
                    'invoices.currency', 'invoices.total', 'invoices.paid_amount',
                    'invoices.due_amount', 'invoices.issue_date',
                ]),
                'items' => fn ($query) => $query
                    ->select(['id', 'order_id', 'product_name', 'sku', 'variant_snapshot', 'quantity', 'pricing_snapshot'])
                    ->oldest('id')
                    ->limit(1),
                'assignedStaff:id,name,email,phone',
            ])
            ->withCount('items')
            ->when($request->filled('search'), function ($query) use ($request): void {
                $search = trim((string) $request->query('search'));
                $query->where(fn ($nested) => $nested
                    ->where('order_number', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_email', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%"));
            })
            ->when($request->filled('order_status'), fn ($query) => $request->query('order_status') === 'returns'
                ? $query->whereHas('returns')
                : $query->where('order_status', $request->query('order_status')))
            ->when($request->filled('payment_status'), fn ($query) => $query->where('payment_status', $request->query('payment_status')))
            ->when($request->filled('payment_method'), fn ($query) => $query->where('payment_method', $request->query('payment_method')))
            ->when($request->filled('date_from'), fn ($query) => $query->whereDate('placed_at', '>=', $request->query('date_from')))
            ->when($request->filled('date_to'), fn ($query) => $query->whereDate('placed_at', '<=', $request->query('date_to')))
            ->when(
                $request->query('sort') === 'oldest',
                fn ($query) => $query->oldest('placed_at'),
                fn ($query) => $query->latest('placed_at'),
            )
            ->paginate(min(100, max(10, (int) $request->query('per_page', 15))));

        return response()->json([
            'success' => true,
            'data' => collect($orders->items())->map(fn (EcommerceOrder $order): array => $this->item($order)),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'last_page' => $orders->lastPage(),
                'per_page' => $orders->perPage(),
                'total' => $orders->total(),
                'from' => $orders->firstItem(),
                'to' => $orders->lastItem(),
                ...($includeMeta ? ['summary' => [
                    'total' => (int) $summary->total,
                    'pending' => (int) $summary->pending,
                    'confirmed' => (int) $summary->confirmed,
                    'processing' => (int) $summary->processing,
                    'shipped' => (int) $summary->shipped,
                    'ready_to_ship' => (int) $summary->ready_to_ship,
                    'partially_shipped' => (int) $summary->partially_shipped,
                    'delivered' => (int) $summary->delivered,
                    'returns' => $returnsCount,
                    'cancelled' => (int) $summary->cancelled,
                ], 'filter_options' => [
                    'payment_methods' => $paymentMethodOptions,
                ]] : []),
            ],
        ]);
    }

    public function show(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);
        $order->load([
            'items.product:id,product_type',
            'activeInvoice.payments' => fn ($query) => $query->with([
                'receiver:id,name',
                'originalPayment:id,payment_no',
                'refunds:id,original_payment_id,type,status,amount',
                'attachments.media',
            ]),
            'attachments.media',
            'activities' => fn ($query) => $query->limit(50),
            'assignedStaff:id,name,email,phone',
            'shipments.items',
        ])->loadCount('items');

        return response()->json(['success' => true, 'data' => $this->item($order, true)]);
    }

    public function workspace(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);

        return response()->json(['success' => true, 'data' => $this->orderDetails->workspace($order)]);
    }

    public function fulfillment(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);

        return response()->json(['success' => true, 'data' => $this->orderDetails->fulfillment($order)]);
    }

    public function payments(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);

        return response()->json(['success' => true, 'data' => $this->orderDetails->payments($order)]);
    }

    public function returns(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);

        return response()->json(['success' => true, 'data' => $this->orderDetails->returns($order)]);
    }

    public function timeline(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);

        return response()->json(['success' => true, 'data' => $this->orderDetails->timeline($order)]);
    }

    public function collectPayment(
        StorePaymentTransactionRequest $request,
        EcommerceOrder $order,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-payment');
        $this->ensureCanView($request, $order);

        $payment = $this->orderPayments->collect(
            $order,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Payment collected successfully.',
            'payment' => new PaymentTransactionResource($payment),
            'data' => $this->details($order->refresh()),
        ], 201);
    }

    public function voidPayment(
        VoidEcommerceOrderPaymentRequest $request,
        EcommerceOrder $order,
        PaymentTransaction $payment,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-payment');
        $this->ensureCanView($request, $order);
        $this->orderPayments->void(
            $order,
            $payment,
            $request->validated('reason'),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Payment cancelled and order balance updated.',
            'data' => $this->details($order->refresh()),
        ]);
    }

    public function refundPayment(
        RefundPaymentRequest $request,
        EcommerceOrder $order,
        PaymentTransaction $payment,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-refund');
        $this->ensureCanView($request, $order);
        $this->orderPayments->refund(
            $order,
            $payment,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Refund recorded and order balance updated.',
            'data' => $this->details($order->refresh()),
        ], 201);
    }

    public function paymentReceipt(
        Request $request,
        EcommerceOrder $order,
        PaymentTransaction $payment,
    ): mixed {
        $this->authorizePaymentHistoryAccess($request);
        $this->ensureCanView($request, $order);

        return $this->paymentReceipts->inline(
            $this->orderPayments->findForReceipt($order, $payment->id),
        );
    }

    public function downloadPaymentReceipt(
        Request $request,
        EcommerceOrder $order,
        PaymentTransaction $payment,
    ): mixed {
        $this->authorizePaymentHistoryAccess($request);
        $this->ensureCanView($request, $order);

        return $this->paymentReceipts->download(
            $this->orderPayments->findForReceipt($order, $payment->id),
        );
    }

    public function quick(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);
        $order->load([
            'items' => fn ($query) => $query->limit(4),
            'activeInvoice.payments' => fn ($query) => $query->with([
                'receiver:id,name',
                'originalPayment:id,payment_no',
                'refunds:id,original_payment_id,type,status,amount',
                'attachments.media',
            ]),
            'assignedStaff:id,name,email,phone',
            'shipments' => fn ($query) => $query->with('items')->limit(3),
        ])->loadCount('items');

        return response()->json(['success' => true, 'data' => $this->item($order, true)]);
    }

    public function update(UpdateEcommerceOrderRequest $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureCanView($request, $order);
        $data = $request->validated();
        $this->authorizePermission(
            $request,
            $data['order_status'] === 'cancelled' ? 'ecommerce-orders-cancel' : 'ecommerce-orders-edit',
        );
        $order = $this->lifecycle->transition(
            $order,
            $data['order_status'],
            $request->user()?->id,
            'admin',
            $data['note'] ?? null,
        )->load([
            'activeInvoice',
            'activities' => fn ($query) => $query->limit(50),
        ])->loadCount('items');

        return response()->json(['success' => true, 'message' => 'Order updated.', 'data' => $this->details($order)]);
    }

    public function cancelItems(
        CancelEcommerceOrderItemsRequest $request,
        EcommerceOrder $order,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-cancel');
        $this->ensureCanView($request, $order);
        $order = $this->itemCancellations->cancel(
            $order,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => $order->order_status === 'cancelled'
                ? 'Order cancelled and balances updated.'
                : 'Selected items cancelled and balances updated.',
            'data' => $this->details($order),
        ]);
    }

    public function bulkStatus(Request $request): JsonResponse
    {
        $data = $request->validate([
            'order_ids' => ['required', 'array', 'min:1', 'max:100'],
            'order_ids.*' => ['integer', 'distinct', 'exists:ecommerce_orders,id'],
            'order_status' => ['required', Rule::in(['confirmed', 'completed', 'cancelled'])],
        ]);
        $this->authorizePermission(
            $request,
            $data['order_status'] === 'cancelled' ? 'ecommerce-orders-cancel' : 'ecommerce-orders-edit',
        );

        $orders = $this->visibleOrders($request)
            ->whereKey($data['order_ids'])
            ->get();
        abort_unless($orders->count() === count($data['order_ids']), 403);
        $result = $this->lifecycle->bulkTransition(
            $orders,
            $data['order_status'],
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => $result['skipped']
                ? "{$result['updated']} orders updated; ".count($result['skipped']).' skipped because their current state does not allow this action.'
                : "{$result['updated']} orders updated successfully.",
            'data' => $result,
        ]);
    }

    public function assignStaff(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-assign');
        $this->ensureCanView($request, $order);
        $data = $request->validate([
            'assigned_to' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where(fn ($query) => $query->where('status', 'active')),
            ],
        ]);

        $order = $this->assignments->assign(
            $order,
            isset($data['assigned_to']) ? (int) $data['assigned_to'] : null,
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => $order->assigned_to ? 'Order assigned successfully.' : 'Staff assignment removed.',
            'data' => $this->details($order),
        ]);
    }

    public function verifyPayment(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-payment');
        $this->ensureCanView($request, $order);
        $order = $this->offlinePayments->verify($order, $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Payment verified successfully.',
            'data' => $this->details($order),
        ]);
    }

    public function rejectPayment(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-payment');
        $this->ensureCanView($request, $order);
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        $order = $this->offlinePayments->reject(
            $order,
            $request->user()?->id,
            $data['reason'] ?? null,
        );

        return response()->json([
            'success' => true,
            'message' => 'Payment submission rejected.',
            'data' => $this->details($order),
        ]);
    }

    public function storeShipment(
        StoreEcommerceShipmentRequest $request,
        EcommerceOrder $order,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-edit');
        $this->ensureCanView($request, $order);
        $order = $this->shipments->create($order, $request->validated(), $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Shipment created successfully.',
            'data' => $this->details($order),
        ], 201);
    }

    public function updateShipment(
        UpdateEcommerceShipmentRequest $request,
        EcommerceOrder $order,
        EcommerceShipment $shipment,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-edit');
        $this->ensureCanView($request, $order);
        $order = $this->shipments->updateStatus(
            $order,
            $shipment,
            $request->validated('status'),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Shipment status updated.',
            'data' => $this->details($order),
        ]);
    }

    public function storeReturn(
        StoreEcommerceReturnRequest $request,
        EcommerceOrder $order,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-returns');
        $this->ensureCanView($request, $order);
        $order = $this->returns->create(
            $order,
            $request->validated(),
            $request->user()?->id,
            false,
        );

        return response()->json([
            'success' => true,
            'message' => 'Return request created.',
            'data' => $this->details($order),
        ], 201);
    }

    public function updateReturn(
        UpdateEcommerceReturnRequest $request,
        EcommerceOrder $order,
        EcommerceReturn $return,
    ): JsonResponse {
        $this->authorizePermission($request, 'ecommerce-orders-returns');
        $this->ensureCanView($request, $order);
        $order = $this->returns->transition(
            $order,
            $return,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Return updated.',
            'data' => $this->details($order),
        ]);
    }

    public function completeReturn(
        CompleteEcommerceReturnRequest $request,
        EcommerceOrder $order,
        EcommerceReturn $return,
    ): JsonResponse {
        $this->authorizePermission(
            $request,
            $request->boolean('refund') ? 'ecommerce-orders-refund' : 'ecommerce-orders-returns',
        );
        $this->ensureCanView($request, $order);
        $order = $this->returns->complete(
            $order,
            $return,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => $request->boolean('refund')
                ? 'Return completed and refund recorded.'
                : 'Return completed without a payment refund.',
            'data' => $this->details($order),
        ]);
    }

    public function paymentProof(Request $request, EcommerceOrder $order, Attachment $attachment): StreamedResponse
    {
        $this->ensureCanView($request, $order);
        abort_unless(
            $attachment->attachable_type === EcommerceOrder::MORPH_CLASS
            && (int) $attachment->attachable_id === (int) $order->id
            && $attachment->title === 'Payment proof',
            404,
        );

        $media = $attachment->media()->firstOrFail();

        return MediaStorage::filesystem($media->disk)->download(
            $media->path,
            $media->original_name ?: 'payment-proof',
        );
    }

    private function details(EcommerceOrder $order): array
    {
        $order->load([
            'items.product:id,product_type',
            'activeInvoice.payments' => fn ($query) => $query->with([
                'receiver:id,name',
                'originalPayment:id,payment_no',
                'refunds:id,original_payment_id,type,status,amount',
                'attachments.media',
            ]),
            'attachments.media',
            'activities' => fn ($query) => $query->limit(50),
            'assignedStaff:id,name,email,phone',
            'shipments.items',
            'returns.items.orderItem',
        ])->loadCount('items');

        return $this->item($order, true);
    }

    private function item(EcommerceOrder $order, bool $details = false): array
    {
        $invoice = $order->relationLoaded('activeInvoice') ? $order->activeInvoice : null;
        $firstItem = $order->relationLoaded('items') ? $order->items->first() : null;
        $orderItemsById = $details && $order->relationLoaded('items')
            ? $order->items->keyBy('id')
            : collect();
        $shipmentQuantities = [];

        if ($details && $order->relationLoaded('shipments')) {
            foreach ($order->shipments as $shipment) {
                foreach ($shipment->items as $shipmentItem) {
                    $itemId = (int) $shipmentItem->order_item_id;
                    $quantity = (int) $shipmentItem->quantity;
                    $shipmentQuantities[$itemId] ??= ['allocated' => 0, 'shipped' => 0];

                    if ($shipment->status !== 'cancelled') {
                        $shipmentQuantities[$itemId]['allocated'] += $quantity;
                    }
                    if (in_array($shipment->status, ['shipped', 'delivered'], true)) {
                        $shipmentQuantities[$itemId]['shipped'] += $quantity;
                    }
                }
            }
        }

        return [
            'id' => $order->id,
            'order_number' => $order->order_number,
            'sales_channel' => $order->sales_channel,
            'order_source' => $order->order_source,
            'customer_name' => $order->customer_name,
            'customer_email' => $order->customer_email,
            'customer_phone' => $order->customer_phone,
            'items_count' => $order->items_count,
            'currency' => $order->currency,
            'grand_total' => $order->grand_total,
            'order_status' => $order->order_status,
            'payment_status' => $invoice?->payment_status ?: $order->payment_status,
            'payment_method' => $order->payment_method,
            'assigned_to' => $order->assigned_to,
            'assigned_staff' => $order->relationLoaded('assignedStaff') && $order->assignedStaff ? [
                'id' => $order->assignedStaff->id,
                'name' => $order->assignedStaff->name,
                'email' => $order->assignedStaff->email,
                'phone' => $order->assignedStaff->phone,
            ] : null,
            'payment_method_name' => data_get($order->metadata, 'payment_method_name'),
            'shipping_city' => data_get($order->shipping_address, 'city')
                ?: data_get($order->shipping_address, 'state'),
            'item_preview' => $firstItem ? [
                'product_name' => $firstItem->product_name,
                'sku' => $firstItem->sku,
                'image' => data_get($firstItem->pricing_snapshot, 'image'),
                'variant' => $firstItem->variant_snapshot,
                'quantity' => $firstItem->quantity,
            ] : null,
            'invoice' => $invoice ? [
                'id' => $invoice->id,
                'invoice_no' => $invoice->invoice_no,
                'status' => $invoice->status,
                'payment_status' => $invoice->payment_status,
                'currency' => $invoice->currency,
                'total' => $invoice->total,
                'paid_amount' => $invoice->paid_amount,
                'due_amount' => $invoice->due_amount,
                'issue_date' => $invoice->issue_date?->toDateString(),
                'payments' => $invoice->relationLoaded('payments')
                    ? PaymentTransactionResource::collection($invoice->payments)->resolve()
                    : [],
            ] : null,
            'placed_at' => $order->placed_at,
            'requires_shipping' => $details
                ? $order->items->contains(fn ($item): bool => ! $item->product || $item->product->product_type !== 'digital')
                : null,
            ...($details ? [
                'subtotal' => $order->subtotal,
                'discount_total' => $order->discount_total,
                'shipping_total' => $order->shipping_total,
                'payment_fee' => $order->payment_fee,
                'tax_total' => $order->tax_total,
                'billing_address' => $order->billing_address,
                'shipping_address' => $order->shipping_address,
                'customer_note' => $order->customer_note,
                'created_at' => $order->created_at,
                'payment_submission' => data_get($order->metadata, 'payment_submission'),
                'fulfilment' => [
                    'shipping_method' => data_get($order->metadata, 'fulfilment.shipping_method'),
                    'courier' => data_get($order->metadata, 'fulfilment.courier'),
                    'tracking_number' => data_get($order->metadata, 'fulfilment.tracking_number'),
                ],
                'shipments' => $order->relationLoaded('shipments')
                    ? $order->shipments->map(fn (EcommerceShipment $shipment): array => [
                        'id' => $shipment->id,
                        'shipment_number' => $shipment->shipment_number,
                        'status' => $shipment->status,
                        'courier_name' => $shipment->courier_name,
                        'tracking_number' => $shipment->tracking_number,
                        'tracking_url' => $shipment->tracking_url,
                        'note' => $shipment->note,
                        'shipped_at' => $shipment->shipped_at,
                        'delivered_at' => $shipment->delivered_at,
                        'created_at' => $shipment->created_at,
                        'items' => $shipment->items->map(function ($shipmentItem) use ($orderItemsById): array {
                            $orderItem = $orderItemsById->get($shipmentItem->order_item_id);

                            return [
                                'order_item_id' => $shipmentItem->order_item_id,
                                'product_name' => $orderItem?->product_name,
                                'quantity' => $shipmentItem->quantity,
                            ];
                        })->values(),
                    ])->values()
                    : [],
                'returns' => $this->returns->details($order),
                'payment_proof' => $order->relationLoaded('attachments')
                    && ($proof = $order->attachments->firstWhere('title', 'Payment proof'))
                    && $proof->media
                        ? [
                            'id' => $proof->id,
                            'name' => $proof->media->original_name,
                            'mime_type' => $proof->media->mime_type,
                        ]
                        : null,
                'status_history' => $order->relationLoaded('activities')
                    ? $order->activities->where('group', 'order_status')->map(fn ($activity): array => [
                        'id' => $activity->id,
                        'from_status' => data_get($activity->old_values, 'order_status'),
                        'to_status' => data_get($activity->new_values, 'order_status'),
                        'source' => data_get($activity->data, 'source'),
                        'note' => $activity->description,
                        'changed_by' => $activity->actor_name,
                        'created_at' => $activity->created_at,
                    ])->values()
                    : [],
                'activity_history' => $order->relationLoaded('activities')
                    ? $order->activities->map(fn ($activity): array => [
                        'id' => $activity->id,
                        'group' => $activity->group,
                        'type' => $activity->type,
                        'title' => $activity->title,
                        'description' => $activity->description,
                        'source' => data_get($activity->data, 'source'),
                        'changed_by' => $activity->actor_name,
                        'created_at' => $activity->created_at,
                    ])->values()
                    : [],
                'items' => $order->items->map(function ($item) use ($shipmentQuantities): array {
                    $quantities = $shipmentQuantities[(int) $item->id] ?? ['allocated' => 0, 'shipped' => 0];

                    return [
                        'id' => $item->id,
                        'product_id' => $item->product_id,
                        'variant_id' => $item->variant_id,
                        'product_name' => $item->product_name,
                        'sku' => $item->sku,
                        'image' => data_get($item->pricing_snapshot, 'image'),
                        'variant' => $item->variant_snapshot,
                        'quantity' => $item->quantity,
                        'regular_unit_price' => $item->regular_unit_price,
                        'unit_price' => $item->unit_price,
                        'line_total' => $item->line_total,
                        'discount_total' => $item->discount_total,
                        'pricing_source' => $item->pricing_source,
                        'allocated_quantity' => $quantities['allocated'],
                        'shipped_quantity' => $quantities['shipped'],
                        'remaining_quantity' => max(0, $item->quantity - $quantities['allocated']),
                    ];
                })->values(),
            ] : []),
        ];
    }

    private function visibleOrders(Request $request, ?bool $canViewAll = null): Builder
    {
        $query = EcommerceOrder::query();
        $user = $request->user();

        if (! ($canViewAll ?? $this->canViewAll($request))) {
            $query->where('assigned_to', $user?->id);
        }

        return $query;
    }

    private function ensureCanView(Request $request, EcommerceOrder $order): void
    {
        $user = $request->user();

        abort_unless($this->canViewAll($request) || (int) $order->assigned_to === (int) $user?->id, 403);
    }

    private function canViewAll(Request $request): bool
    {
        $user = $request->user();

        return (bool) ($user?->isSuperAdmin() || $user?->hasPermission('ecommerce-orders'));
    }

    private function authorizePermission(Request $request, string $permission): void
    {
        $user = $request->user();

        abort_unless($user?->isSuperAdmin() || $user?->hasPermission($permission), 403);
    }

    private function authorizePaymentHistoryAccess(Request $request): void
    {
        $user = $request->user();
        abort_unless(
            $user?->isSuperAdmin()
            || $user?->hasPermission('ecommerce-orders-payment')
            || $user?->hasPermission('ecommerce-orders-refund'),
            403,
        );
    }
}
