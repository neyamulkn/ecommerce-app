<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\MultiVendor\Http\Requests\ListSellerReturnsRequest;
use Modules\MultiVendor\Http\Requests\UpdateSellerReturnRequest;
use Modules\MultiVendor\Http\Resources\SellerReturnResource;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\MultiVendor\Services\SellerPortalSettings;
use Modules\MultiVendor\Services\SellerReturnService;

class SellerReturnController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerReturnService $returns,
        private readonly SellerPortalSettings $settings,
    ) {}

    public function index(ListSellerReturnsRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $page = $this->returns->paginate($seller, $request->validated());
        $request->attributes->set('seller_returns_enabled', $this->settings->sellersManageReturns());

        return response()->json([
            'success' => true,
            'message' => 'Returns loaded.',
            'data' => SellerReturnResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function show(Request $request, EcommerceReturn $return): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $request->attributes->set('seller_returns_enabled', $this->settings->sellersManageReturns());

        return ApiResponse::success(new SellerReturnResource($this->returns->details($seller, $return)));
    }

    public function update(UpdateSellerReturnRequest $request, EcommerceReturn $return): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $request->attributes->set('seller_returns_enabled', true);

        return ApiResponse::success(
            new SellerReturnResource($this->returns->transition(
                $seller,
                $return,
                $request->validated(),
                $request->user('seller'),
            )),
            'Return updated.',
        );
    }
}
