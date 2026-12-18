<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\HRM\Http\Requests\SaveEmploymentTypeRequest;
use Modules\HRM\Models\EmploymentType;

class EmploymentTypeController extends Controller
{
    public function index(): JsonResponse
    {
        return ApiResponse::success(EmploymentType::query()->orderBy('name')->get());
    }

    public function store(SaveEmploymentTypeRequest $request): JsonResponse
    {
        return ApiResponse::success(EmploymentType::create($request->validated()), 'Employment type created.', 201);
    }

    public function update(SaveEmploymentTypeRequest $request, EmploymentType $employmentType): JsonResponse
    {
        $employmentType->update($request->validated());

        return ApiResponse::success($employmentType, 'Employment type updated.');
    }

    public function destroy(EmploymentType $employmentType): JsonResponse
    {
        $employmentType->delete();

        return ApiResponse::success(null, 'Employment type deleted.');
    }
}
