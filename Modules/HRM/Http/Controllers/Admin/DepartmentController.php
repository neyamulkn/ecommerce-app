<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Department;

class DepartmentController extends Controller
{
    public function index(): JsonResponse
    {
        return ApiResponse::success(Department::query()->with('branch:id,name')->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:190',
            'code' => 'required|string|max:50|unique:hrm_departments,code',
            'branch_id' => 'nullable|exists:hrm_branches,id',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'sometimes|boolean',
        ]);

        return ApiResponse::success(Department::create($data)->load('branch:id,name'), 'Department created.', 201);
    }

    public function update(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:190',
            'code' => 'sometimes|required|string|max:50|unique:hrm_departments,code,'.$department->id,
            'branch_id' => 'nullable|exists:hrm_branches,id',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'sometimes|boolean',
        ]);

        $department->update($data);

        return ApiResponse::success($department->load('branch:id,name'), 'Department updated.');
    }

    public function destroy(Department $department): JsonResponse
    {
        $department->delete();

        return ApiResponse::success(null, 'Department deleted.');
    }
}
