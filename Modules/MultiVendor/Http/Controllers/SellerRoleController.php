<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Http\Requests\SaveSellerRoleRequest;
use Modules\MultiVendor\Http\Resources\SellerRoleResource;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\MultiVendor\Services\SellerRoleService;

class SellerRoleController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerRoleService $roles,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'cursor' => ['sometimes', 'nullable', 'string'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);
        $page = $this->roles->paginate($seller, $filters);

        return response()->json([
            'success' => true,
            'message' => 'Roles loaded.',
            'data' => SellerRoleResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $roles = Role::query()
            ->select(['id', 'name'])
            ->where('role_for', 'vendor')
            ->where('seller_id', $seller->id)
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(100)
            ->get();

        return ApiResponse::success($roles);
    }

    public function permissions(Request $request): JsonResponse
    {
        $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success($this->roles->permissionOptions());
    }

    public function store(SaveSellerRoleRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $role = $this->roles->create($seller, $request->validated(), $request->user('seller')->id);

        return ApiResponse::success(new SellerRoleResource($role), 'Role created.', 201);
    }

    public function update(SaveSellerRoleRequest $request, Role $role): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $role = $this->roles->update($seller, $role, $request->validated());

        return ApiResponse::success(new SellerRoleResource($role), 'Role updated.');
    }

    public function destroy(Request $request, Role $role): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $this->roles->delete($seller, $role);

        return ApiResponse::success(null, 'Role deleted.');
    }
}
