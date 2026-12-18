<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\EmployeeQualification;

class EmployeeQualificationController extends Controller
{
    public function store(Request $request, Employee $employee): JsonResponse
    {
        $data = $request->validate([
            'type' => 'required|in:education,experience,skill,certification',
            'title' => 'required|string|max:190',
            'institution' => 'nullable|string|max:190',
            'field_of_study' => 'nullable|string|max:190',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'description' => 'nullable|string|max:1000',
        ]);

        $qualification = $employee->qualifications()->create($data);

        return ApiResponse::success($qualification, 'Qualification added.', 201);
    }

    public function update(Request $request, Employee $employee, EmployeeQualification $qualification): JsonResponse
    {
        abort_if($qualification->employee_id !== $employee->id, 404);

        $data = $request->validate([
            'type' => 'sometimes|required|in:education,experience,skill,certification',
            'title' => 'sometimes|required|string|max:190',
            'institution' => 'nullable|string|max:190',
            'field_of_study' => 'nullable|string|max:190',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'description' => 'nullable|string|max:1000',
        ]);

        $qualification->update($data);

        return ApiResponse::success($qualification, 'Qualification updated.');
    }

    public function destroy(Employee $employee, EmployeeQualification $qualification): JsonResponse
    {
        abort_if($qualification->employee_id !== $employee->id, 404);

        $qualification->delete();

        return ApiResponse::success(null, 'Qualification removed.');
    }
}
