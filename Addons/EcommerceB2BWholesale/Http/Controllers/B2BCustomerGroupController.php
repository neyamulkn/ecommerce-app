<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Http\Requests\B2BCustomerGroupIndexRequest;
use Addons\EcommerceB2BWholesale\Http\Requests\B2BCustomerGroupMemberIndexRequest;
use Addons\EcommerceB2BWholesale\Http\Requests\SaveB2BCustomerGroupRequest;
use Addons\EcommerceB2BWholesale\Http\Resources\B2BCustomerGroupResource;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Services\B2BCustomerGroupMatcher;
use Addons\EcommerceB2BWholesale\Services\B2BCustomerGroupService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class B2BCustomerGroupController extends Controller
{
    public function __construct(
        private readonly B2BCustomerGroupService $groups,
        private readonly B2BCustomerGroupMatcher $matcher,
    ) {}

    public function index(B2BCustomerGroupIndexRequest $request): JsonResponse
    {
        $paginator = $this->groups->paginate($request->validated());

        return ApiResponse::paginated($paginator, B2BCustomerGroupResource::collection($paginator->getCollection()));
    }

    public function customerOptions(B2BCustomerGroupMemberIndexRequest $request): JsonResponse
    {
        $paginator = $this->groups->customerOptions($request->validated());

        return ApiResponse::paginated($paginator, $paginator->items());
    }

    public function meta(): JsonResponse
    {
        return ApiResponse::success($this->matcher->meta());
    }

    public function preview(Request $request): JsonResponse
    {
        return ApiResponse::success($this->matcher->preview(
            (array) $request->input('filters', []),
            (int) $request->input('page', 1),
            (int) $request->input('per_page', 10),
        ));
    }

    public function store(SaveB2BCustomerGroupRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new B2BCustomerGroupResource($this->groups->create($request->validated(), $request->user())),
            'Customer group created.',
            201,
        );
    }

    public function show(B2BCustomerGroup $group): JsonResponse
    {
        return ApiResponse::success(new B2BCustomerGroupResource($this->groups->load($group)));
    }

    public function update(SaveB2BCustomerGroupRequest $request, B2BCustomerGroup $group): JsonResponse
    {
        return ApiResponse::success(
            new B2BCustomerGroupResource($this->groups->update($group, $request->validated(), $request->user())),
            'Customer group updated.',
        );
    }

    public function destroy(Request $request, B2BCustomerGroup $group): JsonResponse
    {
        $this->groups->delete($group, $request->user());

        return ApiResponse::success(message: 'Customer group deleted. Assigned customers were kept.');
    }
}
