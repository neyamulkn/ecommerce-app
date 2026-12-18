<?php

namespace Addons\SellerSubscriptions\Http\Controllers;

use Addons\SellerSubscriptions\Http\Requests\AssignSellerSubscriptionRequest;
use Addons\SellerSubscriptions\Http\Requests\CancelSellerSubscriptionRequest;
use Addons\SellerSubscriptions\Http\Requests\ListSellerSubscriptionRequest;
use Addons\SellerSubscriptions\Http\Requests\SellerSubscriptionOptionRequest;
use Addons\SellerSubscriptions\Http\Resources\SellerSubscriptionResource;
use Addons\SellerSubscriptions\Models\SellerSubscription;
use Addons\SellerSubscriptions\Services\SellerSubscriptionService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class SellerSubscriptionController extends Controller
{
    public function __construct(private readonly SellerSubscriptionService $subscriptions) {}

    public function index(ListSellerSubscriptionRequest $request): JsonResponse
    {
        $page = $this->subscriptions->subscriptions($request->validated());

        return $this->cursorResponse(SellerSubscriptionResource::collection($page->items()), $page);
    }

    public function store(AssignSellerSubscriptionRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new SellerSubscriptionResource($this->subscriptions->assign($request->validated(), $request->user())),
            'Seller subscription assigned.',
            201,
        );
    }

    public function cancel(CancelSellerSubscriptionRequest $request, SellerSubscription $subscription): JsonResponse
    {
        return ApiResponse::success(
            new SellerSubscriptionResource($this->subscriptions->cancel($subscription, $request->user())),
            'Seller subscription cancelled.',
        );
    }

    public function sellerOptions(SellerSubscriptionOptionRequest $request): JsonResponse
    {
        $filters = $request->validated();

        return ApiResponse::success($this->subscriptions->sellerOptions(
            trim((string) ($filters['search'] ?? '')),
            isset($filters['selected_id']) ? (int) $filters['selected_id'] : null,
        ));
    }

    public function planOptions(): JsonResponse
    {
        return ApiResponse::success($this->subscriptions->planOptions());
    }

    private function cursorResponse(mixed $items, mixed $page): JsonResponse
    {
        return response()->json([
            'success' => true,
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
