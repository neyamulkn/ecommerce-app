<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Branch;

class BranchController extends Controller
{
    public function index(): JsonResponse
    {
        return ApiResponse::success(Branch::query()->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:190',
            'code' => 'required|string|max:50|unique:hrm_branches,code',
            'address' => 'nullable|string|max:500',
            'phone' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:190',
            'is_active' => 'sometimes|boolean',
        ]);

        return ApiResponse::success(Branch::create($data), 'Branch created.', 201);
    }

    public function update(Request $request, Branch $branch): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:190',
            'code' => 'sometimes|required|string|max:50|unique:hrm_branches,code,'.$branch->id,
            'address' => 'nullable|string|max:500',
            'phone' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:190',
            'is_active' => 'sometimes|boolean',
        ]);

        $branch->update($data);

        return ApiResponse::success($branch, 'Branch updated.');
    }

    public function destroy(Branch $branch): JsonResponse
    {
        $branch->delete();

        return ApiResponse::success(null, 'Branch deleted.');
    }
}
