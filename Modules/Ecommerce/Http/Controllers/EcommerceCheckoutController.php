<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\ApplyEcommerceCouponRequest;
use Modules\Ecommerce\Http\Requests\ChooseEcommerceDeliveryAreaRequest;
use Modules\Ecommerce\Http\Requests\PlaceEcommerceOrderRequest;
use Modules\Ecommerce\Http\Requests\StartEcommerceCheckoutRequest;
use Modules\Ecommerce\Services\EcommerceCheckoutService;

class EcommerceCheckoutController extends Controller
{
    public function __construct(private readonly EcommerceCheckoutService $checkout) {}

    public function store(StartEcommerceCheckoutRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Checkout is ready.',
            'data' => $this->checkout->start($request, $request->validated()),
        ], 201);
    }

    public function show(Request $request): JsonResponse
    {
        [$session, $token] = $this->checkout->current($request);

        return response()->json([
            'success' => true,
            'data' => $this->checkout->summary(
                $session,
                $request,
                $token,
                strictCoupon: false,
                selectedPaymentMethod: $request->query('payment_method'),
            ),
        ]);
    }

    public function place(PlaceEcommerceOrderRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Your order has been placed.',
            'data' => $this->checkout->place($request, $request->validated()),
        ], 201);
    }

    public function area(ChooseEcommerceDeliveryAreaRequest $request): JsonResponse
    {
        return response()->json(['success' => true, 'data' => $this->checkout->chooseArea(
            $request,
            (int) $request->validated('location_id'),
            $request->validated('payment_method'),
        )]);
    }

    public function coupon(ApplyEcommerceCouponRequest $request): JsonResponse
    {
        return response()->json(['success' => true, 'data' => $this->checkout->applyCoupon(
            $request,
            $request->validated('code'),
            $request->validated('payment_method'),
        )]);
    }
}
