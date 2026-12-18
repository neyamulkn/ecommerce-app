<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Http\Requests\B2BCustomerIndexRequest;
use Addons\EcommerceB2BWholesale\Http\Requests\SaveB2BCustomerRequest;
use Addons\EcommerceB2BWholesale\Http\Resources\B2BCustomerResource;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use Addons\EcommerceB2BWholesale\Services\B2BCustomerService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class B2BCustomerController extends Controller
{
    public function __construct(private readonly B2BCustomerService $customers) {}

    public function index(B2BCustomerIndexRequest $request): JsonResponse
    {
        $paginator = $this->customers->paginate($request->validated());

        return ApiResponse::paginated($paginator, B2BCustomerResource::collection($paginator->getCollection()));
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success($this->customers->options());
    }

    public function store(SaveB2BCustomerRequest $request): JsonResponse
    {
        return ApiResponse::success(new B2BCustomerResource($this->customers->create($request->validated(), $request->user())), 'B2B customer added.', 201);
    }

    public function show(B2BCustomerProfile $profile): JsonResponse
    {
        return ApiResponse::success(new B2BCustomerResource($this->customers->load($profile)));
    }

    public function update(SaveB2BCustomerRequest $request, B2BCustomerProfile $profile): JsonResponse
    {
        return ApiResponse::success(new B2BCustomerResource($this->customers->update($profile, $request->validated(), $request->user())), 'B2B customer updated.');
    }

    public function destroy(Request $request, B2BCustomerProfile $profile): JsonResponse
    {
        $this->customers->delete($profile, $request->user());

        return ApiResponse::success(message: 'B2B access removed. The core customer was kept.');
    }
}
