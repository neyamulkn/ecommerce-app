<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\LeaveType;
use Modules\HRM\Services\LeaveService;

class LeaveBalanceController extends Controller
{
    public function __construct(private readonly LeaveService $leaves) {}

    public function index(Request $request): JsonResponse
    {
        $year = (int) $request->input('year', now(business_timezone())->year);

        if ($request->filled('employee_id')) {
            $employee = Employee::findOrFail($request->input('employee_id'));

            return ApiResponse::success($this->leaves->balancesFor($employee, $year));
        }

        $perPage = min(24, max(1, (int) $request->input('per_page', 9)));
        $employees = Employee::query()
            ->select(['id', 'name', 'employee_number', 'photo', 'department_id', 'status'])
            ->with('department:id,name')
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->search($request->input('search'))
            ->when($request->input('department_id'), fn ($query, $id) => $query->where('department_id', $id))
            ->orderBy('name')
            ->paginate($perPage)
            ->withQueryString();

        $items = $this->leaves->balanceGroupsFor($employees->getCollection(), $year);

        return ApiResponse::success([
            'items' => $items,
            'meta' => ApiResponse::paginationMeta($employees),
        ]);
    }

    public function adjust(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_id' => 'required|exists:hrm_employees,id',
            'leave_type_id' => 'required|exists:hrm_leave_types,id',
            'year' => 'required|integer|min:2000|max:2100',
            'allocated' => 'required|numeric|min:0|max:365',
            'carried_forward' => 'sometimes|numeric|min:0|max:365',
        ]);

        $employee = Employee::findOrFail($data['employee_id']);
        $leaveType = LeaveType::findOrFail($data['leave_type_id']);
        $carriedForward = (float) ($data['carried_forward'] ?? 0);

        if ($carriedForward > (float) $leaveType->carry_forward_max) {
            return ApiResponse::error("Unused days from last year cannot exceed {$leaveType->carry_forward_max} day(s) for {$leaveType->name}.", 422, [
                'carried_forward' => ['The unused days from last year exceed this leave type policy.'],
            ]);
        }

        $balance = $this->leaves->ensureBalance($employee, $leaveType, $data['year']);
        $balance->update([
            'allocated' => $data['allocated'],
            'carried_forward' => $carriedForward,
        ]);

        return ApiResponse::success($balance, 'Leave balance updated.');
    }
}
