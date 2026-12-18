<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Designation;

class DesignationController extends Controller
{
    public function index(): JsonResponse
    {
        return ApiResponse::success(Designation::query()->with('department:id,name')->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:190',
            'department_id' => 'nullable|exists:hrm_departments,id',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'sometimes|boolean',
        ]);

        return ApiResponse::success(Designation::create($data)->load('department:id,name'), 'Designation created.', 201);
    }

    public function update(Request $request, Designation $designation): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:190',
            'department_id' => 'nullable|exists:hrm_departments,id',
            'description' => 'nullable|string|max:1000',
            'is_active' => 'sometimes|boolean',
        ]);

        $designation->update($data);

        return ApiResponse::success($designation->load('department:id,name'), 'Designation updated.');
    }

    public function destroy(Designation $designation): JsonResponse
    {
        $designation->delete();

        return ApiResponse::success(null, 'Designation deleted.');
    }
}
