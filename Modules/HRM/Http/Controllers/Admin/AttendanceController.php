<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Modules\HRM\Http\Requests\DailyAttendanceRequest;
use Modules\HRM\Http\Requests\MarkManualAttendanceRequest;
use Modules\HRM\Http\Requests\MonthlyAttendanceRequest;
use Modules\HRM\Models\Attendance;
use Modules\HRM\Models\Employee;
use Modules\HRM\Services\AttendanceCsvService;
use Modules\HRM\Services\AttendanceService;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttendanceController extends Controller
{
    public function __construct(
        private readonly AttendanceService $attendance,
        private readonly AttendanceCsvService $attendanceCsv,
    ) {}

    public function daily(DailyAttendanceRequest $request): JsonResponse
    {
        $filters = $request->validated();
        $date = $filters['date'] ?? now(business_timezone())->toDateString();
        $status = $filters['status'] ?? null;
        unset($filters['date'], $filters['status']);

        $allRows = $this->attendance->dailyList($date, $filters);

        $summary = [
            'employees' => $allRows->count(),
            'working' => $allRows->whereIn('status', ['present', 'late', 'half_day', 'wfh'])->count(),
            'present' => $allRows->where('status', 'present')->count(),
            'late' => $allRows->filter(fn ($row) => $row['status'] === 'late' || ($row['attendance']?->late_minutes ?? 0) > 0)->count(),
            'absent' => $allRows->where('status', 'absent')->count(),
            'half_day' => $allRows->where('status', 'half_day')->count(),
            'wfh' => $allRows->where('status', 'wfh')->count(),
            'leave' => $allRows->where('status', 'leave')->count(),
            'holiday' => $allRows->where('status', 'holiday')->count(),
            'week_off' => $allRows->where('status', 'week_off')->count(),
            'off_day' => $allRows->whereIn('status', ['holiday', 'week_off'])->count(),
            'not_marked' => $allRows->where('status', 'not_marked')->count(),
        ];

        $rows = $status
            ? $allRows->where('status', $status)->values()
            : $allRows;

        return ApiResponse::success(['date' => $date, 'rows' => $rows->values(), 'summary' => $summary]);
    }

    public function monthly(MonthlyAttendanceRequest $request): JsonResponse
    {
        $data = $request->validated();
        $month = (int) ($data['month'] ?? now(business_timezone())->month);
        $year = (int) ($data['year'] ?? now(business_timezone())->year);

        return ApiResponse::success($this->attendance->monthlySheet($month, $year, $data));
    }

    public function exportMonthly(MonthlyAttendanceRequest $request): StreamedResponse
    {
        return $this->attendanceCsv->exportMonthly($request->validated());
    }

    public function checkIn(Request $request): JsonResponse
    {
        $data = $request->validate(['employee_id' => 'required|exists:hrm_employees,id', 'time' => 'nullable|date']);
        $employee = Employee::findOrFail($data['employee_id']);
        $attendance = $this->attendance->checkIn($employee, isset($data['time']) ? Carbon::parse($data['time'], business_timezone()) : null, 'manual');

        return ApiResponse::success($attendance, 'Checked in.');
    }

    public function checkOut(Request $request): JsonResponse
    {
        $data = $request->validate(['employee_id' => 'required|exists:hrm_employees,id', 'time' => 'nullable|date']);
        $employee = Employee::findOrFail($data['employee_id']);
        $attendance = $this->attendance->checkOut($employee, isset($data['time']) ? Carbon::parse($data['time'], business_timezone()) : null, 'manual');

        return ApiResponse::success($attendance, 'Checked out.');
    }

    public function markManual(MarkManualAttendanceRequest $request): JsonResponse
    {
        $data = $request->validated();

        $employee = Employee::findOrFail($data['employee_id']);
        $existingAttendance = Attendance::query()
            ->where('employee_id', $employee->id)
            ->forDate($data['date'])
            ->exists();

        if ($existingAttendance && blank($data['notes'] ?? null)) {
            throw ValidationException::withMessages([
                'notes' => 'A change reason is required when updating existing attendance.',
            ]);
        }

        $attendance = $this->attendance->markManual(
            $employee,
            $data['date'],
            $data,
            $request->user()?->id,
            ['ip_address' => $request->ip(), 'user_agent' => $request->userAgent()],
        );

        return ApiResponse::success($attendance, 'Attendance saved.');
    }

    public function bulkMark(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_ids' => 'required|array|min:1',
            'employee_ids.*' => 'exists:hrm_employees,id',
            'date' => 'required|date',
            'status' => 'required|in:present,absent,late,half_day,wfh,leave,holiday',
        ]);

        $employees = Employee::whereIn('id', $data['employee_ids'])->get();
        $count = $this->attendance->bulkMark($employees, $data['date'], $data['status'], $request->user()?->id);

        return ApiResponse::success(['count' => $count], "Marked {$count} previously unrecorded employee(s) as {$data['status']}.");
    }
}
