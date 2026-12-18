<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CustomerAudienceIndexRequest;
use App\Http\Requests\CustomerAudiencePreviewRequest;
use App\Http\Requests\CustomerCandidateIndexRequest;
use App\Http\Requests\SaveCustomerAudienceRequest;
use App\Http\Resources\CustomerAudienceResource;
use App\Models\CustomerAudience;
use App\Services\CustomerAudienceService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CustomerAudienceController extends Controller
{
    public function __construct(private readonly CustomerAudienceService $audiences) {}

    public function index(CustomerAudienceIndexRequest $request): JsonResponse
    {
        $items = $this->audiences->paginate($request->validated());

        return ApiResponse::paginated($items, CustomerAudienceResource::collection($items));
    }

    public function metadata(): JsonResponse
    {
        return ApiResponse::success($this->audiences->metadata());
    }

    public function options(Request $request): JsonResponse
    {
        return ApiResponse::success($this->audiences->options((string) $request->query('search', '')));
    }

    public function preview(CustomerAudiencePreviewRequest $request): JsonResponse
    {
        $validated = $request->validated();

        return ApiResponse::success($this->audiences->preview(
            (array) ($validated['filters'] ?? []),
            $validated['cursor'] ?? null,
            (int) ($validated['per_page'] ?? 15),
            (bool) ($validated['include_count'] ?? true),
        ));
    }

    public function customerCandidates(CustomerCandidateIndexRequest $request): JsonResponse
    {
        $items = $this->audiences->customerCandidates($request->validated());

        return ApiResponse::paginated($items, $items->items());
    }

    public function store(SaveCustomerAudienceRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new CustomerAudienceResource($this->audiences->save($request->validated(), null, $request->user()->id)),
            'Customer audience created.',
            201,
        );
    }

    public function update(SaveCustomerAudienceRequest $request, CustomerAudience $customerAudience): JsonResponse
    {
        return ApiResponse::success(
            new CustomerAudienceResource($this->audiences->save($request->validated(), $customerAudience, $request->user()->id)),
            'Customer audience updated.',
        );
    }

    public function show(CustomerAudience $customerAudience): JsonResponse
    {
        if ($customerAudience->type === 'static') {
            $customerAudience->load('members:id');
        }

        return ApiResponse::success(new CustomerAudienceResource($customerAudience));
    }

    public function destroy(CustomerAudience $customerAudience): JsonResponse
    {
        if (Schema::hasTable('ecommerce_coupon_targets')) {
            abort_if(DB::table('ecommerce_coupon_targets')
                ->where('target_type', 'audience')
                ->where('target_id', $customerAudience->id)
                ->exists(), 422, 'This audience is used by an ecommerce coupon.');
        }

        $customerAudience->delete();

        return ApiResponse::success(message: 'Customer audience deleted.');
    }
}
