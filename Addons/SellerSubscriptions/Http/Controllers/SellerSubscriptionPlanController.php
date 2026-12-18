<?php

namespace Addons\SellerSubscriptions\Http\Controllers;

use Addons\SellerSubscriptions\Http\Requests\ListSellerSubscriptionRequest;
use Addons\SellerSubscriptions\Http\Requests\SaveSellerSubscriptionPlanRequest;
use Addons\SellerSubscriptions\Http\Resources\SellerSubscriptionPlanResource;
use Addons\SellerSubscriptions\Models\SellerSubscriptionPlan;
use Addons\SellerSubscriptions\Services\SellerSubscriptionService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class SellerSubscriptionPlanController extends Controller
{
    public function __construct(private readonly SellerSubscriptionService $subscriptions) {}

    public function index(ListSellerSubscriptionRequest $request): JsonResponse
    {
        $page = $this->subscriptions->plans($request->validated());

        return response()->json([
            'success' => true,
            'data' => SellerSubscriptionPlanResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function store(SaveSellerSubscriptionPlanRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new SellerSubscriptionPlanResource($this->subscriptions->savePlan($request->validated(), $request->user())),
            'Subscription plan created.',
            201,
        );
    }

    public function update(SaveSellerSubscriptionPlanRequest $request, SellerSubscriptionPlan $plan): JsonResponse
    {
        return ApiResponse::success(
            new SellerSubscriptionPlanResource($this->subscriptions->savePlan($request->validated(), $request->user(), $plan)),
            'Subscription plan updated.',
        );
    }

    public function destroy(SellerSubscriptionPlan $plan): JsonResponse
    {
        $this->subscriptions->deletePlan($plan);

        return ApiResponse::success(message: 'Subscription plan deleted.');
    }
}
