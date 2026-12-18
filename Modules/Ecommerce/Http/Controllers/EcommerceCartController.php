<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\AddEcommerceCartItemRequest;
use Modules\Ecommerce\Http\Requests\ApplyEcommerceCouponRequest;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceCartItemRequest;
use Modules\Ecommerce\Models\EcommerceCartItem;
use Modules\Ecommerce\Services\EcommerceCartService;

class EcommerceCartController extends Controller
{
    public function __construct(private readonly EcommerceCartService $carts) {}

    public function show(Request $request): JsonResponse
    {
        [$cart, $token] = $this->carts->current($request);

        return response()->json(['success' => true, 'data' => $this->carts->summary($cart, $request, $token)]);
    }

    public function store(AddEcommerceCartItemRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Product added to cart.',
            'data' => $this->carts->add($request, $request->validated()),
        ]);
    }

    public function update(
        UpdateEcommerceCartItemRequest $request,
        EcommerceCartItem $item,
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => 'Cart updated.',
            'data' => $this->carts->update($request, $item, (int) $request->validated('quantity')),
        ]);
    }

    public function coupon(ApplyEcommerceCouponRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->carts->applyCoupon($request, $request->validated('code')),
        ]);
    }

    public function destroy(Request $request, EcommerceCartItem $item): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Item removed from cart.',
            'data' => $this->carts->remove($request, $item),
        ]);
    }
}
