<?php

namespace Modules\MultiVendor\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Ecommerce\Http\Resources\EcommerceProductListResource;
use Modules\MultiVendor\Http\Requests\ListSellerFinanceRequest;
use Modules\MultiVendor\Http\Requests\ListSellerOrdersRequest;
use Modules\MultiVendor\Http\Requests\ListSellerProductsRequest;
use Modules\MultiVendor\Http\Resources\SellerLedgerEntryResource;
use Modules\MultiVendor\Http\Resources\SellerOrderResource;
use Modules\MultiVendor\Http\Resources\SellerPayoutResource;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Services\SellerFinanceService;
use Modules\MultiVendor\Services\SellerOrderService;
use Modules\MultiVendor\Services\SellerProfileService;

class SellerProfileController extends Controller
{
    public function __construct(
        private readonly SellerProfileService $profiles,
        private readonly SellerOrderService $orders,
        private readonly SellerFinanceService $finance,
    ) {}

    public function products(ListSellerProductsRequest $request, Seller $seller): JsonResponse
    {
        $page = $this->profiles->products($seller, $request->validated());

        return ApiResponse::paginated($page, EcommerceProductListResource::collection($page->items()));
    }

    public function orders(ListSellerOrdersRequest $request, Seller $seller): JsonResponse
    {
        $page = $this->orders->paginate($seller, $request->validated());

        return ApiResponse::paginated($page, SellerOrderResource::collection($page->items()));
    }

    public function financeSummary(Seller $seller): JsonResponse
    {
        return ApiResponse::success($this->finance->summary($seller));
    }

    public function transactions(ListSellerFinanceRequest $request, Seller $seller): JsonResponse
    {
        $page = $this->finance->transactions($seller, $request->validated());

        return ApiResponse::paginated($page, SellerLedgerEntryResource::collection($page->items()));
    }

    public function payouts(ListSellerFinanceRequest $request, Seller $seller): JsonResponse
    {
        $page = $this->finance->payouts($seller, $request->validated());

        return ApiResponse::paginated($page, SellerPayoutResource::collection($page->items()));
    }
}
