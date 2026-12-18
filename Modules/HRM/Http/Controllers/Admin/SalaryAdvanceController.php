<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\SalaryAdvance;
use Modules\HRM\Services\HRMNotificationService;

class SalaryAdvanceController extends Controller
{
    public function __construct(private readonly HRMNotificationService $hrmNotifications) {}

    public function index(Request $request): JsonResponse
    {
        $advances = SalaryAdvance::query()
            ->with(['employee:id,name,employee_number', 'approvedBy:id,name'])
            ->when($request->input('status'), fn ($q, $status) => $q->where('status', $status))
            ->when($request->input('employee_id'), fn ($q, $id) => $q->where('employee_id', $id))
            ->latest('created_at')
            ->paginate((int) $request->input('per_page', 15));

        return response()->json($advances);
    }

    public function store(Request $request, Employee $employee): JsonResponse
    {
        $data = $request->validate([
            'amount' => 'required|numeric|min:1',
            'reason' => 'nullable|string|max:1000',
        ]);

        $advance = $employee->salaryAdvances()->create([
            'amount' => $data['amount'],
            'reason' => $data['reason'] ?? null,
            'status' => 'pending',
        ]);

        $this->hrmNotifications->notifyMany(
            $this->hrmNotifications->usersWithPermission('hrm-payroll-manage'),
            'hrm.salary_advance.submitted',
            'New salary advance request',
            "{$employee->name} requested a salary advance of {$advance->amount}.",
            $advance,
            ['route' => '/hrm/payroll?tab=adjustments'],
        );

        return ApiResponse::success($advance, 'Salary advance requested.', 201);
    }

    public function approve(Request $request, SalaryAdvance $salaryAdvance): JsonResponse
    {
        if ($salaryAdvance->status !== 'pending') {
            return ApiResponse::error('This salary advance request has already been decided.', 422);
        }

        $salaryAdvance->update([
            'status' => 'approved',
            'approved_by' => $request->user()?->id,
            'approved_at' => now(),
        ]);

        $this->notifyDecided($salaryAdvance, approved: true);

        return ApiResponse::success($salaryAdvance, 'Salary advance approved. It will be deducted in the next payroll run.');
    }

    public function reject(SalaryAdvance $salaryAdvance): JsonResponse
    {
        if ($salaryAdvance->status !== 'pending') {
            return ApiResponse::error('This salary advance request has already been decided.', 422);
        }

        $salaryAdvance->update(['status' => 'rejected']);

        $this->notifyDecided($salaryAdvance, approved: false);

        return ApiResponse::success($salaryAdvance, 'Salary advance rejected.');
    }

    private function notifyDecided(SalaryAdvance $salaryAdvance, bool $approved): void
    {
        $salaryAdvance->loadMissing('employee');

        if (! $salaryAdvance->employee->user_id) {
            return;
        }

        $verb = $approved ? 'approved' : 'rejected';

        $this->hrmNotifications->notify(
            $salaryAdvance->employee->user_id,
            "hrm.salary_advance.{$verb}",
            "Salary advance {$verb}",
            "Your salary advance request for {$salaryAdvance->amount} was {$verb}.",
            $salaryAdvance,
            ['route' => '/hrm/payroll?tab=adjustments'],
        );
    }
}
