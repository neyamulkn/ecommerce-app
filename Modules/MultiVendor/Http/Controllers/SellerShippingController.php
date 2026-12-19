<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Http\Requests\SaveSellerShippingRatesRequest;
use Modules\MultiVendor\Services\SellerShippingRateService;

class SellerShippingController extends Controller
{
    public function __construct(private readonly SellerShippingRateService $rates) {}

    public function show(Request $request): JsonResponse
    {
        return ApiResponse::success($this->rates->overview($request->attributes->get('seller_account')));
    }

    public function update(SaveSellerShippingRatesRequest $request): JsonResponse
    {
        return ApiResponse::success(
            $this->rates->save($request->attributes->get('seller_account'), $request->validated('rates')),
            'Delivery rates saved.',
        );
    }
}
