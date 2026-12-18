<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Http\Requests\ListSellerFinanceRequest;
use Modules\MultiVendor\Http\Requests\SaveSellerPayoutMethodRequest;
use Modules\MultiVendor\Http\Requests\StoreSellerPayoutRequest;
use Modules\MultiVendor\Http\Resources\SellerLedgerEntryResource;
use Modules\MultiVendor\Http\Resources\SellerPayoutMethodResource;
use Modules\MultiVendor\Http\Resources\SellerPayoutResource;
use Modules\MultiVendor\Models\SellerPayout;
use Modules\MultiVendor\Models\SellerPayoutMethod;
use Modules\MultiVendor\Services\SellerFinanceService;
use Modules\MultiVendor\Services\SellerPortalAccountService;

class SellerFinanceController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerFinanceService $finance,
    ) {}

    public function summary(Request $request): JsonResponse
    {
        return ApiResponse::success($this->finance->summary($this->accounts->activeSeller($request->user('seller'))));
    }

    public function transactions(ListSellerFinanceRequest $request): JsonResponse
    {
        $page = $this->finance->transactions($this->accounts->activeSeller($request->user('seller')), $request->validated());

        return $this->cursorResponse(SellerLedgerEntryResource::collection($page->items()), $page, 'Transactions loaded.');
    }

    public function payouts(ListSellerFinanceRequest $request): JsonResponse
    {
        $page = $this->finance->payouts($this->accounts->activeSeller($request->user('seller')), $request->validated());

        return $this->cursorResponse(SellerPayoutResource::collection($page->items()), $page, 'Payouts loaded.');
    }

    public function methods(Request $request): JsonResponse
    {
        $items = $this->finance->methods($this->accounts->activeSeller($request->user('seller')));

        return ApiResponse::success(SellerPayoutMethodResource::collection($items));
    }

    public function storeMethod(SaveSellerPayoutMethodRequest $request): JsonResponse
    {
        $method = $this->finance->saveMethod($this->accounts->activeSeller($request->user('seller')), $request->validated());

        return ApiResponse::success(new SellerPayoutMethodResource($method), 'Payout method saved.', 201);
    }

    public function updateMethod(SaveSellerPayoutMethodRequest $request, SellerPayoutMethod $method): JsonResponse
    {
        $method = $this->finance->saveMethod($this->accounts->activeSeller($request->user('seller')), $request->validated(), $method);

        return ApiResponse::success(new SellerPayoutMethodResource($method), 'Payout method updated.');
    }

    public function destroyMethod(Request $request, SellerPayoutMethod $method): JsonResponse
    {
        $this->finance->deleteMethod($this->accounts->activeSeller($request->user('seller')), $method);

        return ApiResponse::success(message: 'Payout method removed.');
    }

    public function requestPayout(StoreSellerPayoutRequest $request): JsonResponse
    {
        $payout = $this->finance->requestPayout(
            $this->accounts->activeSeller($request->user('seller')),
            $request->validated(),
            $request->user('seller'),
        );

        return ApiResponse::success(new SellerPayoutResource($payout), 'Payout requested.', 201);
    }

    public function cancelPayout(Request $request, SellerPayout $payout): JsonResponse
    {
        $payout = $this->finance->cancelPayout($this->accounts->activeSeller($request->user('seller')), $payout);

        return ApiResponse::success(new SellerPayoutResource($payout), 'Payout request cancelled.');
    }

    private function cursorResponse(mixed $items, mixed $page, string $message): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $items,
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }
}
