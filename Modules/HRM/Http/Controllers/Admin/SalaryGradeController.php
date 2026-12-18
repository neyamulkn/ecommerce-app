<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\SalaryGrade;

class SalaryGradeController extends Controller
{
    public function index(): JsonResponse
    {
        return ApiResponse::success(SalaryGrade::query()->orderBy('min_salary')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:190',
            'min_salary' => 'required|numeric|min:0',
            'max_salary' => 'required|numeric|min:0|gte:min_salary',
            'is_active' => 'sometimes|boolean',
        ]);

        return ApiResponse::success(SalaryGrade::create($data), 'Salary grade created.', 201);
    }

    public function update(Request $request, SalaryGrade $salaryGrade): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:190',
            'min_salary' => 'sometimes|required|numeric|min:0',
            'max_salary' => 'sometimes|required|numeric|min:0|gte:min_salary',
            'is_active' => 'sometimes|boolean',
        ]);

        $salaryGrade->update($data);

        return ApiResponse::success($salaryGrade, 'Salary grade updated.');
    }

    public function destroy(SalaryGrade $salaryGrade): JsonResponse
    {
        $salaryGrade->delete();

        return ApiResponse::success(null, 'Salary grade deleted.');
    }
}
