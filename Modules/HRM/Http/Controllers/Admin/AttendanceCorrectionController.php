<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Http\Requests\DecideAttendanceCorrectionRequest;
use Modules\HRM\Http\Requests\StoreAttendanceCorrectionRequest;
use Modules\HRM\Models\AttendanceCorrection;
use Modules\HRM\Models\Employee;
use Modules\HRM\Services\AttendanceService;

class AttendanceCorrectionController extends Controller
{
    public function __construct(private readonly AttendanceService $attendance) {}

    public function index(Request $request): JsonResponse
    {
        $corrections = AttendanceCorrection::query()
            ->with(['employee:id,name,employee_number', 'reviewedBy:id,name'])
            ->when($request->input('status'), fn ($q, $status) => $q->where('status', $status))
            ->latest('created_at')
            ->paginate((int) $request->input('per_page', 15));

        return response()->json($corrections);
    }

    public function store(StoreAttendanceCorrectionRequest $request, Employee $employee): JsonResponse
    {
        $data = $request->validated();

        $attachmentPath = $request->hasFile('attachment') ? $request->file('attachment')->store('uploads/hrm/corrections', 'public') : null;
        $correction = $this->attendance->submitCorrection($employee, $data, $attachmentPath);

        return ApiResponse::success($correction, 'Correction request submitted.', 201);
    }

    public function approve(DecideAttendanceCorrectionRequest $request, AttendanceCorrection $correction): JsonResponse
    {
        $data = $request->validated();

        $correction = $this->attendance->approveCorrection($correction, $request->user()?->id, $data['comment'] ?? null);

        return ApiResponse::success($correction, 'Correction approved.');
    }

    public function reject(DecideAttendanceCorrectionRequest $request, AttendanceCorrection $correction): JsonResponse
    {
        $data = $request->validated();

        $correction = $this->attendance->rejectCorrection($correction, $request->user()?->id, $data['comment'] ?? null);

        return ApiResponse::success($correction, 'Correction rejected.');
    }
}
