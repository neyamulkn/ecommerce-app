<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Ecommerce\Http\Requests\QuoteEcommerceShippingRequest;
use Modules\Ecommerce\Services\EcommerceShippingQuoteService;
use Modules\Ecommerce\Services\EcommerceShippingZoneService;

class EcommerceShippingQuoteController extends Controller
{
    public function areas(EcommerceShippingZoneService $zones): JsonResponse
    {
        return ApiResponse::success([
            'countries' => $zones->deliveryAreas(),
            'default_country_id' => $zones->defaultCountryId(),
        ]);
    }

    public function quote(QuoteEcommerceShippingRequest $request, EcommerceShippingQuoteService $quotes): JsonResponse
    {
        return ApiResponse::success($quotes->quote($request, $request->validated()));
    }
}
