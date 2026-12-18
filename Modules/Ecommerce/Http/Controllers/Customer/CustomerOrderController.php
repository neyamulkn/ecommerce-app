<?php

namespace Modules\Ecommerce\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\PaymentTransaction;
use App\Services\Payment\PaymentReceiptService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\CancelCustomerEcommerceOrderRequest;
use Modules\Ecommerce\Http\Requests\CancelEcommerceOrderItemsRequest;
use Modules\Ecommerce\Http\Requests\StoreEcommerceReturnRequest;
use Modules\Ecommerce\Http\Resources\Customer\CustomerOrderResource;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Services\EcommerceCustomerCancellationService;
use Modules\Ecommerce\Services\EcommerceCustomerOrderService;
use Modules\Ecommerce\Services\EcommerceCustomerPaymentService;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\Ecommerce\Services\EcommerceOrderPaymentService;
use Modules\Ecommerce\Services\EcommerceOrderPolicyService;
use Modules\Ecommerce\Services\EcommerceReturnService;

class CustomerOrderController extends Controller
{
    public function __construct(
        private readonly EcommerceCustomerOrderService $orders,
        private readonly EcommerceCustomerPaymentService $payments,
        private readonly EcommerceReturnService $returns,
        private readonly EcommerceCustomerCancellationService $cancellations,
        private readonly EcommerceOrderItemCancellationService $itemCancellations,
        private readonly EcommerceOrderPolicyService $orderPolicies,
        private readonly EcommerceOrderPaymentService $orderPayments,
        private readonly PaymentReceiptService $paymentReceipts,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        $orders = $this->orders->paginate($customer, $request->only(['order_status', 'per_page']));

        return ApiResponse::success([
            'items' => CustomerOrderResource::collection($orders->getCollection())->resolve($request),
            'meta' => [
                ...ApiResponse::paginationMeta($orders),
                ...($request->boolean('include_summary')
                    ? ['summary' => $this->orders->summary($customer)]
                    : []),
            ],
        ], 'Orders retrieved successfully.');
    }

    public function show(Request $request, int $order): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        $order = $this->orders->find($customer, $order);

        return ApiResponse::success($this->details($request, $order), 'Order retrieved successfully.');
    }

    public function storeReturn(StoreEcommerceReturnRequest $request, int $order): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');
        $order = $this->orders->findForAction($customer, $order);
        $order = $this->returns->create(
            $order,
            $request->validated(),
            $request->user()->id,
            true,
        );
        $order = $this->orders->find($customer, $order->id);

        return ApiResponse::success($this->details($request, $order), 'Your return request has been submitted.');
    }

    public function cancel(CancelCustomerEcommerceOrderRequest $request, int $order): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        $order = $this->orders->findForAction($customer, $order);
        $order = $this->cancellations->cancel(
            $order,
            $request->validated('reason'),
            $request->user()->id,
        );
        $order = $this->orders->find($customer, $order->id);

        return ApiResponse::success($this->details($request, $order), 'Your order has been cancelled.');
    }

    public function cancelItems(CancelEcommerceOrderItemsRequest $request, int $order): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        $order = $this->orders->findForAction($customer, $order);
        $order = $this->itemCancellations->cancel(
            $order,
            $request->validated(),
            $request->user()->id,
            'customer',
        );
        $order = $this->orders->find($customer, $order->id);

        return ApiResponse::success(
            $this->details($request, $order),
            $order->order_status === 'cancelled'
                ? 'Your order has been cancelled.'
                : 'Selected items have been cancelled.',
        );
    }

    public function submitPayment(Request $request, int $order): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');
        $order = $this->orders->findForAction($customer, $order);
        $order = $this->payments->submit($customer, $order, $request->all(), $request->user()->id);
        $order = $this->orders->find($customer, $order->id);

        return ApiResponse::success($this->details($request, $order), 'Payment details submitted for verification.');
    }

    public function downloadPaymentReceipt(
        Request $request,
        int $order,
        PaymentTransaction $payment,
    ): mixed {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');
        $order = $this->orders->findForAction($customer, $order);

        return $this->paymentReceipts->download(
            $this->orderPayments->findForReceipt($order, $payment->id),
        );
    }

    private function details(Request $request, EcommerceOrder $order): array
    {
        $data = (new CustomerOrderResource($order))->resolve($request);
        $data['payment_options'] = $this->payments->options($order);
        $data['returns'] = $this->returns->details($order, true);
        $data['cancellation'] = $this->orderPolicies->customerCancellation($order);

        return $data;
    }
}
