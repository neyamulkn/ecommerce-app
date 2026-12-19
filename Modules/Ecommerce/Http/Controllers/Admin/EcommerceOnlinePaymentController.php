<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\OnlinePayment;
use App\Models\PaymentTransaction;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\RefundOnlinePaymentRequest;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Services\EcommerceOnlineRefundService;

class EcommerceOnlinePaymentController extends Controller
{
    public function __construct(private readonly EcommerceOnlineRefundService $refunds) {}

    public function refund(RefundOnlinePaymentRequest $request, EcommerceOrder $order, PaymentTransaction $payment): JsonResponse
    {
        $this->authorizeOrder($request, $order, 'ecommerce-orders-refund');
        $this->refunds->refund(
            $order, $payment, (float) $request->validated('amount'), $request->validated('reason'), $request->user()?->id,
        );

        return ApiResponse::success(['order_status' => $order->refresh()->order_status], 'The refund is on its way to the customer.');
    }

    public function refundReview(Request $request, EcommerceOrder $order, OnlinePayment $onlinePayment): JsonResponse
    {
        $this->authorizeOrder($request, $order, 'ecommerce-orders-refund');
        $this->refunds->refundReview($order, $onlinePayment, $request->user()?->id);

        return ApiResponse::success(null, 'The money is on its way back to the customer.');
    }

    public function closeReview(Request $request, EcommerceOrder $order, OnlinePayment $onlinePayment): JsonResponse
    {
        $this->authorizeOrder($request, $order, 'ecommerce-orders-payment');
        $this->refunds->closeReview($order, $onlinePayment, $request->user()?->id);

        return ApiResponse::success(null, 'Marked as handled.');
    }

    private function authorizeOrder(Request $request, EcommerceOrder $order, string $permission): void
    {
        $user = $request->user();
        abort_unless($user?->isSuperAdmin() || $user?->hasPermission($permission), 403);
        abort_unless($user->isSuperAdmin() || $user->hasPermission('ecommerce-orders') || (int) $order->assigned_to === (int) $user->id, 403);
    }
}
