<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Http\Requests\SaveSellerStaffRequest;
use Modules\MultiVendor\Http\Resources\SellerStaffResource;
use Modules\MultiVendor\Models\SellerMembership;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\MultiVendor\Services\SellerStaffService;

class SellerStaffController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerStaffService $staff,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => ['sometimes', 'nullable', 'in:active,inactive'],
            'role_id' => ['sometimes', 'nullable', 'integer'],
            'cursor' => ['sometimes', 'nullable', 'string'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);
        $page = $this->staff->paginate($seller, $filters);

        return response()->json([
            'success' => true,
            'message' => 'Staff loaded.',
            'data' => SellerStaffResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function store(SaveSellerStaffRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $membership = $this->staff->create($seller, $request->validated());

        return ApiResponse::success(new SellerStaffResource($membership), 'Staff member added.', 201);
    }

    public function update(
        SaveSellerStaffRequest $request,
        SellerMembership $membership,
    ): JsonResponse {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $membership = $this->staff->update($seller, $membership, $request->validated());

        return ApiResponse::success(new SellerStaffResource($membership), 'Staff member updated.');
    }

    public function destroy(Request $request, SellerMembership $membership): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $this->staff->delete($seller, $membership);

        return ApiResponse::success(null, 'Staff access removed.');
    }
}
