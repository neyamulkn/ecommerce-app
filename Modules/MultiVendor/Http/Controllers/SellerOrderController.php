<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\CancelEcommerceOrderItemsRequest;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Services\EcommerceOrderItemCancellationService;
use Modules\MultiVendor\Http\Requests\ListSellerOrdersRequest;
use Modules\MultiVendor\Http\Requests\StoreSellerShipmentRequest;
use Modules\MultiVendor\Http\Requests\UpdateSellerShipmentRequest;
use Modules\MultiVendor\Http\Resources\SellerOrderResource;
use Modules\MultiVendor\Models\SellerOrder;
use Modules\MultiVendor\Services\SellerOrderFulfillmentService;
use Modules\MultiVendor\Services\SellerOrderService;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\MultiVendor\Services\SellerPortalSettings;

class SellerOrderController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerOrderService $orders,
        private readonly SellerOrderFulfillmentService $fulfillment,
        private readonly SellerPortalSettings $settings,
        private readonly EcommerceOrderItemCancellationService $itemCancellations,
    ) {}

    public function index(ListSellerOrdersRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $page = $this->orders->paginate($seller, $request->validated());
        $request->attributes->set('seller_fulfillment_enabled', $this->settings->sellersManageFulfillment());

        return response()->json([
            'success' => true,
            'message' => 'Orders loaded.',
            'data' => SellerOrderResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function show(Request $request, SellerOrder $sellerOrder): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $request->attributes->set('seller_fulfillment_enabled', $this->settings->sellersManageFulfillment());

        return ApiResponse::success(
            new SellerOrderResource($this->orders->details($seller, $sellerOrder)),
            'Order loaded.',
        );
    }

    public function storeShipment(StoreSellerShipmentRequest $request, SellerOrder $sellerOrder): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $request->attributes->set('seller_fulfillment_enabled', true);

        return ApiResponse::success(
            new SellerOrderResource($this->fulfillment->createShipment(
                $seller,
                $sellerOrder,
                $request->validated(),
                $request->user('seller'),
            )),
            'Shipment created.',
            201,
        );
    }

    public function updateShipment(
        UpdateSellerShipmentRequest $request,
        SellerOrder $sellerOrder,
        EcommerceShipment $shipment,
    ): JsonResponse {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $request->attributes->set('seller_fulfillment_enabled', true);

        return ApiResponse::success(
            new SellerOrderResource($this->fulfillment->updateShipment(
                $seller,
                $sellerOrder,
                $shipment,
                $request->validated('status'),
                $request->user('seller'),
            )),
            'Shipment status updated.',
        );
    }

    public function cancelItems(
        CancelEcommerceOrderItemsRequest $request,
        SellerOrder $sellerOrder,
    ): JsonResponse {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $sellerOrder = $this->orders->details($seller, $sellerOrder);
        $this->itemCancellations->cancel(
            $sellerOrder->order,
            $request->validated(),
            $request->user('seller')?->id,
            'seller',
            $sellerOrder->items->modelKeys(),
        );
        $request->attributes->set('seller_fulfillment_enabled', $this->settings->sellersManageFulfillment());

        return ApiResponse::success(
            new SellerOrderResource($this->orders->details($seller, $sellerOrder->refresh())),
            'Selected items have been cancelled.',
        );
    }
}
