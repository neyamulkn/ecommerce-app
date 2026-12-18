<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Http\Requests\ApplicableB2BPricingRuleRequest;
use Addons\EcommerceB2BWholesale\Http\Requests\B2BPricingRuleIndexRequest;
use Addons\EcommerceB2BWholesale\Http\Requests\SaveB2BPricingRuleRequest;
use Addons\EcommerceB2BWholesale\Http\Resources\B2BPricingRuleResource;
use Addons\EcommerceB2BWholesale\Models\B2BPricingRule;
use Addons\EcommerceB2BWholesale\Services\B2BPricingRuleService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class B2BPricingRuleController extends Controller
{
    public function __construct(private readonly B2BPricingRuleService $rules) {}

    public function index(B2BPricingRuleIndexRequest $request): JsonResponse
    {
        $paginator = $this->rules->paginate($request->validated());

        return ApiResponse::paginated($paginator, B2BPricingRuleResource::collection($paginator->getCollection()));
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success($this->rules->options());
    }

    public function applicable(ApplicableB2BPricingRuleRequest $request): JsonResponse
    {
        $categoryId = $request->validated('category_id');

        return ApiResponse::success([
            'applicable' => $this->rules->hasApplicableRule(
                $categoryId !== null ? (int) $categoryId : null,
            ),
        ]);
    }

    public function store(SaveB2BPricingRuleRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new B2BPricingRuleResource($this->rules->create($request->validated(), $request->user())),
            'Bulk pricing rule created.',
            201,
        );
    }

    public function show(B2BPricingRule $pricingRule): JsonResponse
    {
        return ApiResponse::success(new B2BPricingRuleResource($this->rules->load($pricingRule)));
    }

    public function update(SaveB2BPricingRuleRequest $request, B2BPricingRule $pricingRule): JsonResponse
    {
        return ApiResponse::success(
            new B2BPricingRuleResource($this->rules->update($pricingRule, $request->validated(), $request->user())),
            'Bulk pricing rule updated.',
        );
    }

    public function destroy(B2BPricingRule $pricingRule): JsonResponse
    {
        $this->rules->delete($pricingRule);

        return ApiResponse::success(message: 'Bulk pricing rule deleted.');
    }
}
