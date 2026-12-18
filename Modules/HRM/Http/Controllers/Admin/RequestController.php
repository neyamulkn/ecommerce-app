<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\HRM\Http\Requests\DecideAttendanceCorrectionRequest;
use Modules\HRM\Models\AttendanceCorrection;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Models\SalaryAdvance;
use Modules\HRM\Services\AttendanceService;
use Modules\HRM\Services\LeaveService;
use Modules\HRM\Services\RequestService;
use RuntimeException;

class RequestController extends Controller
{
    public function __construct(
        private readonly RequestService $requests,
        private readonly LeaveService $leaves,
        private readonly AttendanceService $attendance,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'type' => ['nullable', Rule::in(['leave', 'attendance_correction', 'salary_advance'])],
            'status' => ['nullable', 'string'],
            'employee_id' => ['nullable', 'integer'],
            'department_id' => ['nullable', 'integer'],
            'page' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer'],
        ]);

        return response()->json($this->requests->list($filters));
    }

    public function pendingCount(): JsonResponse
    {
        return ApiResponse::success(['count' => $this->requests->pendingCount()]);
    }

    public function approve(DecideAttendanceCorrectionRequest $request, string $type, int $id): JsonResponse
    {
        $data = $request->validated();
        $actor = $request->user();

        try {
            $result = match ($type) {
                'leave' => $this->leaves->approve(LeaveRequest::findOrFail($id), $actor, $data['comment'] ?? null),
                'attendance_correction' => $this->attendance->approveCorrection(AttendanceCorrection::findOrFail($id), $actor?->id, $data['comment'] ?? null),
                'salary_advance' => $this->approveAdvance(SalaryAdvance::findOrFail($id), $actor?->id),
                default => null,
            };
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        if ($result === null) {
            return ApiResponse::error('Unknown request type.', 422);
        }

        return ApiResponse::success($result, 'Request approved.');
    }

    public function reject(DecideAttendanceCorrectionRequest $request, string $type, int $id): JsonResponse
    {
        $data = $request->validated();
        $actor = $request->user();

        try {
            $result = match ($type) {
                'leave' => $this->leaves->reject(LeaveRequest::findOrFail($id), $actor, $data['comment'] ?? null),
                'attendance_correction' => $this->attendance->rejectCorrection(AttendanceCorrection::findOrFail($id), $actor?->id, $data['comment'] ?? null),
                'salary_advance' => $this->rejectAdvance(SalaryAdvance::findOrFail($id)),
                default => null,
            };
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        if ($result === null) {
            return ApiResponse::error('Unknown request type.', 422);
        }

        return ApiResponse::success($result, 'Request rejected.');
    }

    private function approveAdvance(SalaryAdvance $advance, ?int $actorId): SalaryAdvance
    {
        if ($advance->status !== 'pending') {
            throw new RuntimeException('This salary advance request has already been decided.');
        }

        $advance->update(['status' => 'approved', 'approved_by' => $actorId, 'approved_at' => now()]);

        return $advance;
    }

    private function rejectAdvance(SalaryAdvance $advance): SalaryAdvance
    {
        if ($advance->status !== 'pending') {
            throw new RuntimeException('This salary advance request has already been decided.');
        }

        $advance->update(['status' => 'rejected']);

        return $advance;
    }
}
