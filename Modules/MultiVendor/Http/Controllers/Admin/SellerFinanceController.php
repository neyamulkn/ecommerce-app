<?php

namespace Modules\MultiVendor\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Http\Requests\ListSellerFinanceRequest;
use Modules\MultiVendor\Http\Requests\SaveSellerCommissionRuleRequest;
use Modules\MultiVendor\Http\Requests\UpdateSellerPayoutStatusRequest;
use Modules\MultiVendor\Http\Resources\SellerCommissionRuleResource;
use Modules\MultiVendor\Http\Resources\SellerPayoutResource;
use Modules\MultiVendor\Models\SellerCommissionRule;
use Modules\MultiVendor\Models\SellerPayout;
use Modules\MultiVendor\Services\AdminSellerFinanceService;

class SellerFinanceController extends Controller
{
    public function __construct(private readonly AdminSellerFinanceService $finance) {}

    public function summary(): JsonResponse
    {
        return ApiResponse::success($this->finance->summary());
    }

    public function payouts(ListSellerFinanceRequest $request): JsonResponse
    {
        $page = $this->finance->payouts($request->validated());

        return $this->cursorResponse(SellerPayoutResource::collection($page->items()), $page);
    }

    public function updatePayout(UpdateSellerPayoutStatusRequest $request, SellerPayout $payout): JsonResponse
    {
        return ApiResponse::success(
            new SellerPayoutResource($this->finance->transition($payout, $request->validated(), $request->user())),
            'Payout updated.',
        );
    }

    public function rules(ListSellerFinanceRequest $request): JsonResponse
    {
        $page = $this->finance->rules($request->validated());

        return $this->cursorResponse(SellerCommissionRuleResource::collection($page->items()), $page);
    }

    public function storeRule(SaveSellerCommissionRuleRequest $request): JsonResponse
    {
        return ApiResponse::success(new SellerCommissionRuleResource($this->finance->saveRule($request->validated())), 'Commission rule saved.', 201);
    }

    public function updateRule(SaveSellerCommissionRuleRequest $request, SellerCommissionRule $rule): JsonResponse
    {
        return ApiResponse::success(new SellerCommissionRuleResource($this->finance->saveRule($request->validated(), $rule)), 'Commission rule updated.');
    }

    public function destroyRule(SellerCommissionRule $rule): JsonResponse
    {
        $this->finance->deleteRule($rule);

        return ApiResponse::success(message: 'Commission rule removed.');
    }

    public function options(Request $request): JsonResponse
    {
        return ApiResponse::success($this->finance->options(trim((string) $request->query('search', ''))));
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
