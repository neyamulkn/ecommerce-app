<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\HRM\Http\Requests\CancelLeaveRequest;
use Modules\HRM\Http\Requests\DecideLeaveRequest;
use Modules\HRM\Http\Requests\StoreLeaveRequest;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Services\LeaveService;
use RuntimeException;
use Throwable;

class LeaveRequestController extends Controller
{
    public function __construct(private readonly LeaveService $leaves) {}

    public function index(Request $request): JsonResponse
    {
        $requests = LeaveRequest::query()
            ->with(['employee:id,name,employee_number,department_id', 'employee.department:id,name', 'leaveType:id,name,is_paid', 'approver:id,name', 'manager:id,name', 'cancelledBy:id,name'])
            ->when($request->input('status'), fn ($q, $status) => $q->where('status', $status))
            ->when($request->input('employee_id'), fn ($q, $id) => $q->where('employee_id', $id))
            ->when($request->input('department_id'), fn ($q, $id) => $q->whereHas('employee', fn ($eq) => $eq->where('department_id', $id)))
            ->latest('created_at')
            ->paginate(min(100, max(1, (int) $request->input('per_page', 15))));

        return response()->json($requests);
    }

    public function store(StoreLeaveRequest $request, Employee $employee): JsonResponse
    {
        $data = $request->validated();

        $needsAttachment = $this->leaves->attachmentRequired($employee, $data['start_date'], $data['end_date'], (bool) ($data['half_day'] ?? false));

        if ($needsAttachment && ! $request->hasFile('attachment')) {
            return ApiResponse::error('This leave duration requires a supporting attachment before it can be submitted.', 422, [
                'attachment' => ['A supporting document is required for leave requests of this length.'],
            ]);
        }

        if ($request->hasFile('attachment')) {
            $data['attachment'] = $request->file('attachment')->store('uploads/hrm/leave', 'public');
        }

        try {
            $leaveRequest = $this->leaves->request($employee, $data, $request->user());
        } catch (RuntimeException $exception) {
            if (isset($data['attachment'])) {
                Storage::disk('public')->delete($data['attachment']);
            }

            return ApiResponse::error($exception->getMessage(), 422);
        } catch (Throwable $exception) {
            if (isset($data['attachment'])) {
                Storage::disk('public')->delete($data['attachment']);
            }

            throw $exception;
        }

        $message = $leaveRequest->status === 'approved' ? 'Leave request submitted and approved.' : 'Leave request submitted.';

        return ApiResponse::success($leaveRequest->load('leaveType'), $message, 201);
    }

    public function approve(DecideLeaveRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $data = $request->validated();

        try {
            $leaveRequest = $this->leaves->approve($leaveRequest, $request->user(), $data['comment'] ?? null);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($leaveRequest, 'Leave request approved.');
    }

    public function reject(DecideLeaveRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $data = $request->validated();

        try {
            $leaveRequest = $this->leaves->reject($leaveRequest, $request->user(), $data['comment'] ?? null);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($leaveRequest, 'Leave request rejected.');
    }

    public function cancel(CancelLeaveRequest $request, LeaveRequest $leaveRequest): JsonResponse
    {
        try {
            $leaveRequest = $this->leaves->cancel($leaveRequest, $request->user(), $request->validated('reason'));
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        $message = $leaveRequest->status === 'withdrawn'
            ? 'Leave request withdrawn.'
            : 'Leave request cancelled and related balance/attendance restored.';

        return ApiResponse::success($leaveRequest, $message);
    }

    public function calendar(Request $request): JsonResponse
    {
        $start = $request->input('start') ? Carbon::parse($request->input('start')) : now(business_timezone())->startOfWeek();
        $end = $request->input('end') ? Carbon::parse($request->input('end')) : $start->copy()->addDays(6);

        $entries = $this->leaves->calendar(
            $start->toDateString(),
            $end->toDateString(),
            $request->only(['employee_id', 'department_id', 'branch_id']),
        );

        return ApiResponse::success($entries);
    }
}
