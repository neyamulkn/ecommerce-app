<?php

namespace Modules\HRM\Services;

use App\Models\InstalledPackage;
use App\Support\TimezoneDateTime;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\HRM\Models\Attendance;
use Modules\HRM\Models\AttendanceCorrection;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\Holiday;
use Modules\HRM\Models\LeaveRequest;
use RuntimeException;

class AttendanceService
{
    private const WORKING_DAY_MAP = ['mon' => 1, 'tue' => 2, 'wed' => 3, 'thu' => 4, 'fri' => 5, 'sat' => 6, 'sun' => 0];

    public function __construct(
        private readonly HRMNotificationService $hrmNotifications,
        private readonly EmployeeService $employeeService,
    ) {}

    public function submitCorrection(Employee $employee, array $data, ?string $attachmentPath): AttendanceCorrection
    {
        $data = TimezoneDateTime::normalizeFields($data, ['requested_check_in', 'requested_check_out'], business_timezone());
        $existing = $employee->attendances()->whereDate('date', $data['date'])->first();

        $correction = $employee->attendanceCorrections()->create([
            'attendance_id' => $existing?->id,
            'date' => $data['date'],
            'requested_check_in' => $data['requested_check_in'] ?? null,
            'requested_check_out' => $data['requested_check_out'] ?? null,
            'requested_status' => $data['requested_status'] ?? null,
            'reason' => $data['reason'],
            'attachment' => $attachmentPath,
            'status' => 'pending',
        ]);

        $this->hrmNotifications->notifyMany(
            $this->hrmNotifications->usersWithPermission('hrm-attendance-approve'),
            'hrm.attendance_correction.submitted',
            'New attendance correction request',
            "{$employee->name} requested a correction for {$correction->date->toDateString()}.",
            $correction,
            ['route' => '/hrm/requests?type=attendance_correction'],
        );

        return $correction;
    }

    public function checkIn(Employee $employee, ?Carbon $time = null, string $source = 'self'): Attendance
    {
        $time = ($time ?? now())->copy()->utc();
        $date = TimezoneDateTime::forDisplay($time, business_timezone())->toDateString();
        $attendance = $this->findOrNewForDate($employee, $date);
        $isApprovedHalfDayLeave = $this->approvedHalfDayLeave($attendance);

        $lateMinutes = $this->lateMinutes($employee, $time);

        $attendance->fill([
            'check_in' => $time,
            'status' => $isApprovedHalfDayLeave ? 'half_day' : ($lateMinutes > 0 ? 'late' : 'present'),
            'late_minutes' => $lateMinutes,
            'source' => $source,
        ])->save();

        return $attendance;
    }

    public function checkOut(Employee $employee, ?Carbon $time = null, string $source = 'self'): Attendance
    {
        $time = ($time ?? now())->copy()->utc();
        $date = TimezoneDateTime::forDisplay($time, business_timezone())->toDateString();
        $attendance = Attendance::query()
            ->where('employee_id', $employee->id)
            ->whereNotNull('check_in')
            ->whereNull('check_out')
            ->where('check_in', '>=', $time->copy()->subDay())
            ->latest('check_in')
            ->first() ?? $this->findOrNewForDate($employee, $date);
        $isApprovedHalfDayLeave = $this->approvedHalfDayLeave($attendance);

        if (! $attendance->check_in) {
            $attendance->check_in = TimezoneDateTime::startOfDay($date, business_timezone());
        }

        if ($time->lt($attendance->check_in)) {
            throw ValidationException::withMessages([
                'time' => 'Check-out time must be after the check-in time.',
            ]);
        }

        $workedMinutes = max(0, abs($attendance->check_in->diffInMinutes($time)));
        $overtimeMinutes = $this->overtimeMinutes($employee, $workedMinutes);
        $status = $isApprovedHalfDayLeave ? 'half_day' : $this->resolveStatus($employee, $attendance->late_minutes, $workedMinutes);

        $attendance->fill([
            'check_out' => $time,
            'worked_minutes' => $workedMinutes,
            'overtime_minutes' => $overtimeMinutes,
            'status' => $status,
            'source' => $source,
        ])->save();

        return $attendance;
    }

    public function markManual(Employee $employee, string $date, array $data, ?int $markedBy, array $requestContext = []): Attendance
    {
        $data = TimezoneDateTime::normalizeFields($data, ['check_in', 'check_out'], business_timezone());

        return DB::transaction(function () use ($employee, $date, $data, $markedBy, $requestContext): Attendance {
            $attendance = Attendance::query()
                ->where('employee_id', $employee->id)
                ->forDate($date)
                ->lockForUpdate()
                ->first() ?? new Attendance(['employee_id' => $employee->id, 'date' => $date]);
            $isApprovedHalfDayLeave = $this->approvedHalfDayLeave($attendance);
            $wasExisting = $attendance->exists;
            $oldValues = $wasExisting ? $this->attendanceAuditValues($attendance) : null;

            $checkIn = $data['check_in'] ?? null ? Carbon::parse($data['check_in']) : null;
            $checkOut = $data['check_out'] ?? null ? Carbon::parse($data['check_out']) : null;
            $workedMinutes = ($checkIn && $checkOut) ? max(0, abs($checkIn->diffInMinutes($checkOut))) : 0;
            $lateMinutes = $checkIn ? $this->lateMinutes($employee, $checkIn) : 0;
            $status = $isApprovedHalfDayLeave
                ? 'half_day'
                : $this->resolveManualStatus($employee, $data['status'], $checkIn, $workedMinutes, $lateMinutes);

            $attendance->fill([
                'employee_id' => $employee->id,
                'date' => $date,
                'check_in' => $checkIn,
                'check_out' => $checkOut,
                'worked_minutes' => $workedMinutes,
                'late_minutes' => $lateMinutes,
                'overtime_minutes' => $workedMinutes ? $this->overtimeMinutes($employee, $workedMinutes) : 0,
                'status' => $status,
                'source' => 'manual',
                'marked_by' => $markedBy,
                'notes' => $data['notes'] ?? null,
            ])->save();

            if ($wasExisting) {
                $this->employeeService->logActivity(
                    $employee,
                    'attendance_updated',
                    "Attendance for {$date} was updated. Reason: ".($data['notes'] ?? 'Not provided'),
                    [
                        'attendance_id' => $attendance->id,
                        'date' => $date,
                        'old_values' => $oldValues,
                        'new_values' => $this->attendanceAuditValues($attendance),
                        'ip_address' => $requestContext['ip_address'] ?? null,
                        'user_agent' => $requestContext['user_agent'] ?? null,
                    ],
                    $markedBy,
                );
            }

            return $attendance;
        });
    }

    public function applyApprovedLeave(Employee $employee, LeaveRequest $leaveRequest, string $date): Attendance
    {
        return DB::transaction(function () use ($employee, $leaveRequest, $date): Attendance {
            $attendance = Attendance::query()
                ->where('employee_id', $employee->id)
                ->forDate($date)
                ->lockForUpdate()
                ->first() ?? new Attendance(['employee_id' => $employee->id, 'date' => $date]);

            if ($attendance->leave_request_id === $leaveRequest->id) {
                return $attendance;
            }

            if ($attendance->leave_request_id) {
                throw new RuntimeException("Attendance for {$date} is already linked to another approved leave request.");
            }

            $hasWorkedAttendance = $attendance->exists && (
                $attendance->check_in !== null
                || $attendance->check_out !== null
                || $attendance->worked_minutes > 0
            );

            if (! $leaveRequest->half_day && $hasWorkedAttendance) {
                throw new RuntimeException("{$employee->name} already has worked attendance on {$date}. Correct that attendance before approving a full-day leave.");
            }

            $previousValues = $attendance->exists ? $this->leaveAttendanceSnapshot($attendance) : null;
            $periodLabel = $leaveRequest->half_day_period === 'second_half' ? 'Second half' : 'First half';
            $updates = [
                'employee_id' => $employee->id,
                'date' => $date,
                'leave_request_id' => $leaveRequest->id,
                'leave_previous_values' => $previousValues,
                'status' => $leaveRequest->half_day ? 'half_day' : 'leave',
                'source' => $hasWorkedAttendance ? $attendance->source : 'leave',
                'marked_by' => null,
                'notes' => $leaveRequest->half_day
                    ? "Approved leave #{$leaveRequest->id} ({$periodLabel})."
                    : "Approved leave #{$leaveRequest->id}.",
            ];

            if (! $leaveRequest->half_day || ! $hasWorkedAttendance) {
                $updates = array_merge($updates, [
                    'check_in' => null,
                    'check_out' => null,
                    'worked_minutes' => 0,
                    'late_minutes' => 0,
                    'overtime_minutes' => 0,
                ]);
            }

            $attendance->fill($updates)->save();

            $this->employeeService->logActivity(
                $employee,
                'leave_attendance_applied',
                "Approved leave was applied to attendance for {$date}.",
                ['attendance_id' => $attendance->id, 'leave_request_id' => $leaveRequest->id, 'date' => $date],
            );

            return $attendance;
        });
    }

    public function restoreCancelledLeave(LeaveRequest $leaveRequest): void
    {
        DB::transaction(function () use ($leaveRequest): void {
            Attendance::query()
                ->where('leave_request_id', $leaveRequest->id)
                ->lockForUpdate()
                ->get()
                ->each(function (Attendance $attendance) use ($leaveRequest): void {
                    $date = $attendance->date->toDateString();
                    $previousValues = $attendance->leave_previous_values;

                    $hasCurrentWork = $attendance->check_in !== null
                        || $attendance->check_out !== null
                        || $attendance->worked_minutes > 0;

                    if ($hasCurrentWork) {
                        $attendance->fill([
                            'leave_request_id' => null,
                            'leave_previous_values' => null,
                            'status' => $this->resolveStatus($leaveRequest->employee, $attendance->late_minutes, $attendance->worked_minutes),
                            'notes' => $previousValues['notes'] ?? null,
                        ])->save();
                    } elseif (is_array($previousValues) && $previousValues !== []) {
                        $attendance->fill(array_merge($previousValues, [
                            'leave_request_id' => null,
                            'leave_previous_values' => null,
                        ]))->save();
                    } else {
                        $attendance->delete();
                    }

                    $this->employeeService->logActivity(
                        $leaveRequest->employee,
                        'leave_attendance_restored',
                        "Attendance for {$date} was restored after leave cancellation.",
                        ['attendance_id' => $attendance->id, 'leave_request_id' => $leaveRequest->id, 'date' => $date],
                    );
                });
        });
    }

    private function leaveAttendanceSnapshot(Attendance $attendance): array
    {
        $fields = [
            'check_in',
            'check_out',
            'worked_minutes',
            'late_minutes',
            'overtime_minutes',
            'status',
            'source',
            'marked_by',
            'notes',
        ];

        return collect($fields)
            ->mapWithKeys(fn (string $field): array => [$field => $attendance->getRawOriginal($field)])
            ->all();
    }

    private function approvedHalfDayLeave(Attendance $attendance): bool
    {
        if (! $attendance->leave_request_id) {
            return false;
        }

        $leaveRequest = $attendance->leaveRequest()->first();

        if (! $leaveRequest || $leaveRequest->status !== 'approved') {
            return false;
        }

        if (! $leaveRequest->half_day) {
            throw ValidationException::withMessages([
                'attendance' => ['Attendance cannot be recorded while a full-day leave is approved. Cancel the leave first.'],
            ]);
        }

        return true;
    }

    public function bulkMark(Collection $employees, string $date, string $status, ?int $markedBy): int
    {
        $existingEmployeeIds = Attendance::query()
            ->forDate($date)
            ->whereIn('employee_id', $employees->pluck('id'))
            ->pluck('employee_id')
            ->flip();
        $count = 0;

        foreach ($employees as $employee) {
            if ($existingEmployeeIds->has($employee->id)) {
                continue;
            }

            Attendance::create([
                'employee_id' => $employee->id,
                'date' => $date,
                'status' => $status,
                'source' => 'manual',
                'marked_by' => $markedBy,
            ]);
            $count++;
        }

        return $count;
    }

    /**
     * Auto-marks employees absent for a working day that has no attendance
     * record at all. Intended to run once, shortly after end of day, via the
     * scheduled `hrm:mark-absentees` command.
     */
    public function autoMarkAbsentees(string $date): int
    {
        $alreadyMarked = Attendance::query()->forDate($date)->pluck('employee_id');
        $holidays = $this->holidaysForYear((int) Carbon::parse($date)->year);

        $employees = Employee::query()
            ->with('shift')
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->whereNotIn('id', $alreadyMarked)
            ->get();

        $count = 0;

        foreach ($employees as $employee) {
            if (! $this->isWorkingDayForEmployee($employee, $date) || $this->isHolidayForEmployee($employee, $date, $holidays)) {
                continue;
            }

            Attendance::create([
                'employee_id' => $employee->id,
                'date' => $date,
                'status' => 'absent',
                'source' => 'manual',
            ]);
            $count++;
        }

        return $count;
    }

    public function approveCorrection(AttendanceCorrection $correction, ?int $reviewerId, ?string $comment): AttendanceCorrection
    {
        $decidedCorrection = DB::transaction(function () use ($correction, $reviewerId, $comment): AttendanceCorrection {
            $lockedCorrection = AttendanceCorrection::query()
                ->with(['attendance', 'employee.shift'])
                ->lockForUpdate()
                ->findOrFail($correction->id);

            $this->ensureCorrectionPending($lockedCorrection);

            $attendance = $lockedCorrection->attendance
                ?? $lockedCorrection->employee->attendances()->firstOrNew(['date' => $lockedCorrection->date]);
            $attendance->employee_id = $lockedCorrection->employee_id;
            $attendance->date = $lockedCorrection->date;

            if ($lockedCorrection->requested_check_in) {
                $attendance->check_in = $lockedCorrection->requested_check_in;
            }
            if ($lockedCorrection->requested_check_out) {
                $attendance->check_out = $lockedCorrection->requested_check_out;
            }
            if ($lockedCorrection->requested_status) {
                $attendance->status = $lockedCorrection->requested_status;
            }

            if ($attendance->check_out && ! $attendance->check_in) {
                throw ValidationException::withMessages([
                    'requested_check_out' => 'Check-out cannot be applied without an existing or requested check-in.',
                ]);
            }

            if ($attendance->check_in && $attendance->check_out) {
                if ($attendance->check_out->lt($attendance->check_in)) {
                    throw ValidationException::withMessages([
                        'requested_check_out' => 'Check-out must be after check-in.',
                    ]);
                }

                $attendance->worked_minutes = max(0, (int) $attendance->check_in->diffInMinutes($attendance->check_out));
                $attendance->overtime_minutes = $this->overtimeMinutes($lockedCorrection->employee, $attendance->worked_minutes);
            }

            if ($attendance->check_in) {
                $attendance->late_minutes = $this->lateMinutes($lockedCorrection->employee, $attendance->check_in);
                $attendance->status = $this->resolveManualStatus(
                    $lockedCorrection->employee,
                    $attendance->status ?: 'present',
                    $attendance->check_in,
                    (int) $attendance->worked_minutes,
                    (int) $attendance->late_minutes,
                );
            }

            $attendance->source = 'manual';
            $attendance->marked_by = $reviewerId;
            $attendance->save();

            $lockedCorrection->update([
                'attendance_id' => $attendance->id,
                'status' => 'approved',
                'reviewed_by' => $reviewerId,
                'reviewed_at' => now(),
                'reviewer_comment' => $comment,
            ]);

            return $lockedCorrection->refresh()->load(['attendance', 'employee']);
        });

        $this->notifyCorrectionDecided($decidedCorrection, approved: true);

        return $decidedCorrection;
    }

    public function rejectCorrection(AttendanceCorrection $correction, ?int $reviewerId, ?string $comment): AttendanceCorrection
    {
        $decidedCorrection = DB::transaction(function () use ($correction, $reviewerId, $comment): AttendanceCorrection {
            $lockedCorrection = AttendanceCorrection::query()->lockForUpdate()->findOrFail($correction->id);

            $this->ensureCorrectionPending($lockedCorrection);
            $lockedCorrection->update([
                'status' => 'rejected',
                'reviewed_by' => $reviewerId,
                'reviewed_at' => now(),
                'reviewer_comment' => $comment,
            ]);

            return $lockedCorrection->refresh()->load('employee');
        });

        $this->notifyCorrectionDecided($decidedCorrection, approved: false);

        return $decidedCorrection;
    }

    private function ensureCorrectionPending(AttendanceCorrection $correction): void
    {
        if ($correction->status !== 'pending') {
            throw ValidationException::withMessages([
                'correction' => 'This attendance correction has already been decided.',
            ]);
        }
    }

    private function notifyCorrectionDecided(AttendanceCorrection $correction, bool $approved): void
    {
        if (! $correction->employee->user_id) {
            return;
        }

        $verb = $approved ? 'approved' : 'rejected';

        $this->hrmNotifications->notify(
            $correction->employee->user_id,
            "hrm.attendance_correction.{$verb}",
            "Attendance correction {$verb}",
            "Your correction request for {$correction->date->toDateString()} was {$verb}.",
            $correction,
            ['route' => '/hrm/requests?type=attendance_correction'],
        );
    }

    public function dailyList(string $date, array $filters = []): Collection
    {
        $holidays = $this->holidaysForYear((int) Carbon::parse($date)->year);
        $employees = Employee::query()
            ->with(['department:id,name', 'designation:id,name', 'branch:id,name', 'shift:id,name,start_time,end_time'])
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->when($filters['department_id'] ?? null, fn ($q, $v) => $q->where('department_id', $v))
            ->when($filters['branch_id'] ?? null, fn ($q, $v) => $q->where('branch_id', $v))
            ->when($filters['shift_id'] ?? null, fn ($q, $v) => $q->where('shift_id', $v))
            ->when($filters['search'] ?? null, fn ($q) => $q->search($filters['search']))
            ->orderBy('name')
            ->get();

        $attendances = Attendance::query()->forDate($date)->get()->keyBy('employee_id');

        return $employees->map(function (Employee $employee) use ($attendances, $date, $holidays) {
            $attendance = $attendances->get($employee->id);
            $status = $attendance?->status;

            if (! $status) {
                $status = $this->isHolidayForEmployee($employee, $date, $holidays)
                    ? 'holiday'
                    : ($this->isWorkingDayForEmployee($employee, $date) ? 'not_marked' : 'week_off');
            }

            return [
                'employee' => $employee,
                'attendance' => $attendance,
                'date' => $date,
                'status' => $status,
            ];
        })->when($filters['status'] ?? null, fn ($collection, $status) => $collection->filter(fn ($row) => $row['status'] === $status)->values());
    }

    public function dateRangeDetails(Collection $employees, string $from, string $to): Collection
    {
        $start = Carbon::parse($from)->startOfDay();
        $end = Carbon::parse($to)->startOfDay();
        $holidays = collect(range($start->year, $end->year))
            ->flatMap(fn (int $year) => $this->holidaysForYear($year))
            ->unique('id')
            ->values();
        $attendances = Attendance::query()
            ->whereIn('employee_id', $employees->pluck('id'))
            ->between($start->toDateString(), $end->toDateString())
            ->get()
            ->keyBy(fn (Attendance $attendance): string => $attendance->employee_id.'|'.$attendance->date->toDateString());
        $dates = collect();

        for ($date = $start->copy(); $date->lte($end); $date->addDay()) {
            $dates->push($date->toDateString());
        }

        return $employees->flatMap(function (Employee $employee) use ($dates, $attendances, $holidays): Collection {
            return $dates->map(function (string $date) use ($employee, $attendances, $holidays): array {
                $attendance = $attendances->get($employee->id.'|'.$date);
                $holiday = $this->holidayForEmployee($employee, $date, $holidays);
                $status = $attendance?->status;
                $statusLabel = $status;

                if (! $status) {
                    if ($holiday) {
                        $status = 'holiday';
                        $statusLabel = 'Holiday - '.$holiday->name;
                    } elseif (! $this->isWorkingDayForEmployee($employee, $date)) {
                        $status = 'week_off';
                        $statusLabel = 'Week Off';
                    } else {
                        $status = 'not_marked';
                        $statusLabel = 'Not Marked';
                    }
                } elseif ($status === 'holiday' && $holiday) {
                    $statusLabel = 'Holiday - '.$holiday->name;
                }

                return [
                    'employee' => $employee,
                    'date' => $date,
                    'attendance' => $attendance,
                    'status' => $status,
                    'status_label' => $statusLabel,
                ];
            });
        })->values();
    }

    public function monthlySheet(int $month, int $year, array $filters = []): array
    {
        $start = Carbon::create($year, $month, 1)->startOfMonth();
        $end = $start->copy()->endOfMonth();
        $days = $start->daysInMonth;
        $holidays = $this->holidaysForYear($year);

        $employees = Employee::query()
            ->with(['department:id,name', 'branch:id,name', 'shift:id,weekend_days'])
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->when($filters['employee_id'] ?? null, fn ($q, $v) => $q->whereKey($v))
            ->when($filters['department_id'] ?? null, fn ($q, $v) => $q->where('department_id', $v))
            ->when($filters['branch_id'] ?? null, fn ($q, $v) => $q->where('branch_id', $v))
            ->orderBy('name')
            ->get();

        $attendances = Attendance::query()
            ->whereIn('employee_id', $employees->pluck('id'))
            ->between($start->toDateString(), $end->toDateString())
            ->get()
            ->groupBy('employee_id');

        $rows = $employees->map(function (Employee $employee) use ($attendances, $days, $start, $holidays) {
            $byDay = ($attendances->get($employee->id) ?? collect())->keyBy(fn ($attendance) => $attendance->date->day);

            $cells = [];
            $cellDetails = [];
            $summary = [
                'present' => 0,
                'absent' => 0,
                'late' => 0,
                'half_day' => 0,
                'leave' => 0,
                'holiday' => 0,
                'week_off' => 0,
                'wfh' => 0,
                'worked_minutes' => 0,
                'overtime_minutes' => 0,
            ];

            for ($day = 1; $day <= $days; $day++) {
                $attendance = $byDay->get($day);
                $status = $attendance?->status;
                $date = $start->copy()->day($day)->toDateString();

                if (! $status) {
                    $status = $this->isHolidayForEmployee($employee, $date, $holidays)
                        ? 'holiday'
                        : ($this->isWorkingDayForEmployee($employee, $date) ? null : 'week_off');
                }

                $cells[$day] = $status ? self::statusAbbreviation($status) : '-';

                $cellDetails[$day] = $attendance ? [
                    'id' => $attendance->id,
                    'status' => $attendance->status,
                    'check_in' => $attendance->check_in ? TimezoneDateTime::forDisplay($attendance->check_in, business_timezone())->format('H:i') : null,
                    'check_out' => $attendance->check_out ? TimezoneDateTime::forDisplay($attendance->check_out, business_timezone())->format('H:i') : null,
                    'worked_minutes' => $attendance->worked_minutes,
                    'late_minutes' => $attendance->late_minutes,
                    'overtime_minutes' => $attendance->overtime_minutes,
                    'notes' => $attendance->notes,
                ] : null;

                if ($status && array_key_exists($status, $summary)) {
                    $summary[$status]++;
                }

                if ($attendance?->late_minutes > 0 && $status !== 'late') {
                    $summary['late']++;
                }

                $summary['worked_minutes'] += (int) ($attendance?->worked_minutes ?? 0);
                $summary['overtime_minutes'] += (int) ($attendance?->overtime_minutes ?? 0);
            }

            return [
                'employee_id' => $employee->id,
                'name' => $employee->name,
                'employee_number' => $employee->employee_number,
                'department' => $employee->department?->name,
                'work_location' => $employee->branch?->name,
                'cells' => $cells,
                'cell_details' => $cellDetails,
                'summary' => $summary,
            ];
        });

        return ['month' => $month, 'year' => $year, 'days' => $days, 'rows' => $rows->values()];
    }

    public static function statusAbbreviation(string $status): string
    {
        return match ($status) {
            'present' => 'P', 'absent' => 'A', 'late' => 'L', 'half_day' => 'HD',
            'wfh' => 'WFH', 'leave' => 'LV', 'holiday' => 'H', 'week_off' => 'WO', default => '-',
        };
    }

    public function lateMinutes(Employee $employee, Carbon $checkInTime): int
    {
        $shift = $employee->shift;
        $graceMinutes = max(0, (int) ($shift?->grace_minutes ?? $this->settings()['attendance']['grace_minutes'] ?? 10));

        if (! $shift?->start_time) {
            return 0;
        }

        $localDate = TimezoneDateTime::forDisplay($checkInTime, business_timezone())->toDateString();
        $shiftStart = Carbon::parse($localDate.' '.$shift->start_time, business_timezone());
        $allowedUntil = $shiftStart->copy()->addMinutes($graceMinutes);

        return $checkInTime->greaterThan($allowedUntil) ? abs($shiftStart->diffInMinutes($checkInTime)) : 0;
    }

    private function overtimeMinutes(Employee $employee, int $workedMinutes): int
    {
        $shift = $employee->shift;
        $overtimeEnabled = $this->settings()['attendance']['overtime_enabled'] ?? true;

        if (! $shift || ! $shift->overtime_eligible || ! $overtimeEnabled) {
            return 0;
        }

        if ($shift->start_time && $shift->end_time) {
            $shiftStart = Carbon::parse($shift->start_time);
            $shiftEnd = Carbon::parse($shift->end_time);

            if ($shiftEnd->lessThanOrEqualTo($shiftStart)) {
                $shiftEnd->addDay();
            }

            $standardMinutes = max(0, (int) $shiftStart->diffInMinutes($shiftEnd) - ($shift->break_minutes ?? 0));
        } else {
            $standardMinutes = 480;
        }

        return max(0, $workedMinutes - $standardMinutes);
    }

    private function resolveStatus(Employee $employee, int $lateMinutes, int $workedMinutes): string
    {
        $halfDayThreshold = $this->halfDayThresholdMinutes($employee);

        if ($halfDayThreshold > 0 && $workedMinutes > 0 && $workedMinutes <= $halfDayThreshold) {
            return 'half_day';
        }

        return $lateMinutes > 0 ? 'late' : 'present';
    }

    private function resolveManualStatus(Employee $employee, string $selectedStatus, ?Carbon $checkIn, int $workedMinutes, int $lateMinutes): string
    {
        if (! $checkIn || ! in_array($selectedStatus, ['present', 'late', 'half_day'], true)) {
            return $selectedStatus;
        }

        $halfDayThreshold = $this->halfDayThresholdMinutes($employee);

        if ($halfDayThreshold > 0 && $workedMinutes > 0 && $workedMinutes <= $halfDayThreshold) {
            return 'half_day';
        }

        if ($selectedStatus === 'half_day' && ($workedMinutes === 0 || $halfDayThreshold === 0)) {
            return 'half_day';
        }

        return $lateMinutes > 0 ? 'late' : 'present';
    }

    private function halfDayThresholdMinutes(Employee $employee): int
    {
        $shiftThreshold = (int) ($employee->shift?->half_day_threshold_minutes ?? 0);

        if ($shiftThreshold > 0) {
            return $shiftThreshold;
        }

        $defaultHours = (float) ($this->settings()['attendance']['half_day_hours'] ?? 0);

        if ($defaultHours > 0) {
            return (int) round($defaultHours * 60);
        }

        $shift = $employee->shift;

        if (! $shift?->start_time || ! $shift?->end_time) {
            return 0;
        }

        $shiftStart = Carbon::parse($shift->start_time);
        $shiftEnd = Carbon::parse($shift->end_time);

        if ($shiftEnd->lessThanOrEqualTo($shiftStart)) {
            $shiftEnd->addDay();
        }

        $netShiftMinutes = max(0, (int) $shiftStart->diffInMinutes($shiftEnd) - ($shift->break_minutes ?? 0));

        return $netShiftMinutes > 0 ? (int) ceil($netShiftMinutes / 2) : 0;
    }

    private function findOrNewForDate(Employee $employee, string $date): Attendance
    {
        return Attendance::firstOrNew(['employee_id' => $employee->id, 'date' => $date]);
    }

    private function attendanceAuditValues(Attendance $attendance): array
    {
        return [
            'status' => $attendance->status,
            'check_in' => $attendance->check_in?->toIso8601String(),
            'check_out' => $attendance->check_out?->toIso8601String(),
            'worked_minutes' => (int) $attendance->worked_minutes,
            'late_minutes' => (int) $attendance->late_minutes,
            'overtime_minutes' => (int) $attendance->overtime_minutes,
        ];
    }

    private function isWorkingDay(string $date): bool
    {
        $weekendDays = $this->settings()['general']['weekend_days'] ?? ['sat', 'sun'];
        $dow = Carbon::parse($date)->dayOfWeek;

        $weekendDowValues = array_map(fn ($day) => self::WORKING_DAY_MAP[$day] ?? null, $weekendDays);

        return ! in_array($dow, $weekendDowValues, true);
    }

    public function isWorkingDayForEmployee(Employee $employee, string $date): bool
    {
        $weekendDays = $employee->shift?->weekend_days;

        if (empty($weekendDays)) {
            return $this->isWorkingDay($date);
        }

        $dow = Carbon::parse($date)->dayOfWeek;
        $weekendDowValues = array_map(fn ($day) => self::WORKING_DAY_MAP[$day] ?? null, $weekendDays);

        return ! in_array($dow, $weekendDowValues, true);
    }

    private function holidaysForYear(int $year): Collection
    {
        return Holiday::query()
            ->where('is_optional', false)
            ->where(function ($query) use ($year): void {
                $query->whereYear('date', $year)->orWhere('is_recurring', true);
            })
            ->get(['id', 'name', 'date', 'end_date', 'branch_id', 'is_recurring']);
    }

    private function isHolidayForEmployee(Employee $employee, string $date, Collection $holidays): bool
    {
        return $this->holidayForEmployee($employee, $date, $holidays) !== null;
    }

    private function holidayForEmployee(Employee $employee, string $date, Collection $holidays): ?Holiday
    {
        $target = Carbon::parse($date)->startOfDay();

        return $holidays->first(function (Holiday $holiday) use ($employee, $target): bool {
            if ($holiday->branch_id && (int) $holiday->branch_id !== (int) $employee->branch_id) {
                return false;
            }

            if (! $holiday->is_recurring) {
                return $target->betweenIncluded($holiday->date->startOfDay(), ($holiday->end_date ?? $holiday->date)->endOfDay());
            }

            $spanDays = $holiday->date->diffInDays($holiday->end_date ?? $holiday->date);

            foreach ([$target->year - 1, $target->year] as $projectedYear) {
                $start = $holiday->date->copy()->year($projectedYear)->startOfDay();
                $end = $start->copy()->addDays($spanDays)->endOfDay();

                if ($target->betweenIncluded($start, $end)) {
                    return true;
                }
            }

            return false;
        });
    }

    private function settings(): array
    {
        $module = InstalledPackage::query()->where('slug', 'hrm')->first();
        $defaultsPath = base_path('Modules/HRM/Config/settings.php');
        $defaults = is_file($defaultsPath) ? require $defaultsPath : [];

        return array_replace_recursive($defaults, is_array($module?->settings) ? $module->settings : []);
    }
}
