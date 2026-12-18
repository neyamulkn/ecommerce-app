<?php

namespace Modules\HRM\Services;

use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Modules\HRM\Models\Attendance;
use Modules\HRM\Models\AttendanceCorrection;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\LeaveBalance;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Models\PayrollItem;
use Modules\HRM\Models\PayrollRun;
use Modules\HRM\Models\SalaryAdvance;

class ReportService
{
    public function __construct(private readonly AttendanceService $attendance) {}

    public const TYPES = [
        'employee_list' => 'Employee List',
        'headcount_summary' => 'Headcount Summary',
        'new_joiners' => 'New Joiner Report',
        'resignation_termination' => 'Resignation/Termination Report',
        'attendance_details' => 'Attendance Summary',
        'attendance_summary' => 'Attendance Monthly Summary',
        'late_absence' => 'Late & Absence Report',
        'leave_summary' => 'Leave Summary',
        'leave_balance' => 'Leave Balance Report',
        'payroll_summary' => 'Payroll Summary',
        'salary_payment' => 'Salary Payment Report',
        'overtime' => 'Overtime Report',
        'request_summary' => 'Request Summary',
    ];

    public const HIDDEN_TYPES = ['attendance_summary'];

    public function employeeOptions(array $filters): array
    {
        return Employee::query()->select(['id', 'name', 'employee_number'])
            ->when(filled($filters['search'] ?? null), fn ($query) => $query->where(fn ($query) => $query
                ->where('name', 'like', '%'.$filters['search'].'%')
                ->orWhere('employee_number', 'like', '%'.$filters['search'].'%')
                ->when($filters['selected_id'] ?? null, fn ($query, $id) => $query->orWhere('id', $id))))
            ->when($filters['selected_id'] ?? null, fn ($query, $id) => $query->orderByRaw('CASE WHEN id = ? THEN 0 ELSE 1 END', [$id]))
            ->orderBy('name')->limit(min(50, max(1, (int) ($filters['limit'] ?? 20))))
            ->get()->map(fn (Employee $employee): array => [
                'id' => $employee->id, 'title' => $employee->name.' ('.$employee->employee_number.')',
            ])->all();
    }

    public function runPage(string $type, array $filters): array
    {
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = min(100, max(1, (int) ($filters['per_page'] ?? 25)));
        if (in_array($type, ['headcount_summary', 'request_summary'], true)) {
            $report = $this->run($type, $filters);
            $total = count($report['rows']);
            $report['rows'] = array_slice($report['rows'], ($page - 1) * $perPage, $perPage);
            $report['meta'] = ['current_page' => $page, 'last_page' => max(1, (int) ceil($total / $perPage)), 'per_page' => $perPage, 'total' => $total, 'unit' => 'rows'];

            return $report;
        }

        if ($type === 'payroll_summary') {
            $query = $this->payrollRunQuery($filters)->orderByDesc('year')->orderByDesc('month');
        } else {
            $query = $this->reportEmployeeQuery($type, $filters);
            if ($type === 'new_joiners' || $type === 'resignation_termination') {
                $query->orderByDesc($type === 'new_joiners' ? 'joining_date' : 'resigned_at');
            } else {
                $query->orderBy('name');
            }
        }
        $records = $query->withoutEagerLoads()->select('id')->orderBy('id')->paginate($perPage, ['id'], 'page', $page);
        $key = $type === 'payroll_summary' ? '_payroll_run_ids' : '_employee_ids';
        $report = $this->run($type, [...$filters, $key => $records->getCollection()->pluck('id')->all()]);
        $report['meta'] = [
            'current_page' => $records->currentPage(), 'last_page' => $records->lastPage(),
            'per_page' => $records->perPage(), 'total' => $records->total(),
            'unit' => $type === 'payroll_summary' ? 'payroll periods' : 'employees',
        ];

        return $report;
    }

    public function run(string $type, array $filters): array
    {
        return match ($type) {
            'employee_list' => $this->employeeList($filters),
            'headcount_summary' => $this->headcountSummary($filters),
            'new_joiners' => $this->newJoiners($filters),
            'resignation_termination' => $this->resignationTermination($filters),
            'attendance_details' => $this->attendanceDetails($filters),
            'attendance_summary' => $this->attendanceSummary($filters),
            'late_absence' => $this->lateAbsence($filters),
            'leave_summary' => $this->leaveSummary($filters),
            'leave_balance' => $this->leaveBalance($filters),
            'payroll_summary' => $this->payrollSummary($filters),
            'salary_payment' => $this->salaryPayment($filters),
            'overtime' => $this->overtime($filters),
            'request_summary' => $this->requestSummary($filters),
            default => ['columns' => [], 'rows' => []],
        };
    }

    private function baseEmployeeQuery(array $filters)
    {
        return Employee::query()
            ->with(['department:id,name', 'designation:id,name', 'branch:id,name'])
            ->when(array_key_exists('_employee_ids', $filters), fn ($query) => $query->whereIn('id', $filters['_employee_ids']))
            ->when($filters['employee_id'] ?? null, fn ($q, $id) => $q->where('id', $id))
            ->when($filters['department_id'] ?? null, fn ($q, $id) => $q->where('department_id', $id))
            ->when($filters['designation_id'] ?? null, fn ($q, $id) => $q->where('designation_id', $id))
            ->when($filters['branch_id'] ?? null, fn ($q, $id) => $q->where('branch_id', $id))
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status));
    }

    private function employeeList(array $filters): array
    {
        $employees = $this->baseEmployeeQuery($filters)->orderBy('name')->get();

        return [
            'columns' => ['Employee No', 'Name', 'Department', 'Designation', 'Branch', 'Joining Date', 'Status', 'Login Access'],
            'rows' => $employees->map(fn (Employee $e) => [
                $e->employee_number, $e->name, $e->department?->name, $e->designation?->name, $e->branch?->name,
                $e->joining_date?->toDateString(), $e->status, $e->user_id ? 'Linked' : 'No Login',
            ])->all(),
        ];
    }

    private function headcountSummary(array $filters): array
    {
        $employees = $this->baseEmployeeQuery($filters)->get();
        $grouped = $employees->groupBy(fn (Employee $e) => $e->department?->name ?? 'Unassigned');

        return [
            'columns' => ['Department', 'Total', 'Active', 'Probation', 'On Notice', 'Resigned', 'Terminated'],
            'rows' => $grouped->map(fn ($rows, $department) => [
                $department, $rows->count(), $rows->where('status', 'active')->count(), $rows->where('status', 'probation')->count(),
                $rows->where('status', 'on_notice')->count(), $rows->where('status', 'resigned')->count(), $rows->where('status', 'terminated')->count(),
            ])->values()->all(),
        ];
    }

    private function newJoiners(array $filters): array
    {
        $employees = $this->baseEmployeeQuery($filters)
            ->when($filters['date_from'] ?? null, fn ($q, $d) => $q->where('joining_date', '>=', $d))
            ->when($filters['date_to'] ?? null, fn ($q, $d) => $q->where('joining_date', '<=', $d))
            ->orderByDesc('joining_date')
            ->get();

        return [
            'columns' => ['Employee No', 'Name', 'Department', 'Designation', 'Joining Date'],
            'rows' => $employees->map(fn (Employee $e) => [$e->employee_number, $e->name, $e->department?->name, $e->designation?->name, $e->joining_date?->toDateString()])->all(),
        ];
    }

    private function resignationTermination(array $filters): array
    {
        $employees = $this->baseEmployeeQuery($filters)
            ->whereIn('status', ['resigned', 'terminated'])
            ->when($filters['date_from'] ?? null, fn ($q, $d) => $q->where('resigned_at', '>=', $d))
            ->when($filters['date_to'] ?? null, fn ($q, $d) => $q->where('resigned_at', '<=', $d))
            ->orderByDesc('resigned_at')
            ->get();

        return [
            'columns' => ['Employee No', 'Name', 'Department', 'Status', 'Exit Date', 'Reason'],
            'rows' => $employees->map(fn (Employee $e) => [
                $e->employee_number, $e->name, $e->department?->name, $e->status,
                $e->resigned_at?->toDateString(), $e->status === 'terminated' ? $e->termination_reason : $e->resignation_reason,
            ])->all(),
        ];
    }

    private function attendanceSummary(array $filters): array
    {
        [$from, $to] = $this->dateRange($filters);
        $employeeIds = $this->baseEmployeeQuery($filters)->pluck('id');

        $rows = Attendance::query()
            ->whereIn('employee_id', $employeeIds)
            ->between($from, $to)
            ->with('employee:id,name,employee_number')
            ->get()
            ->groupBy('employee_id')
            ->map(function ($records) {
                $employee = $records->first()->employee;
                $workingDays = $records->whereIn('status', ['present', 'late', 'half_day', 'wfh'])->count();
                $workedMinutes = (int) $records->sum('worked_minutes');

                return [
                    $employee?->employee_number, $employee?->name,
                    $workingDays,
                    $records->where('status', 'present')->count(), $this->lateDays($records),
                    $records->where('status', 'absent')->count(), $records->where('status', 'half_day')->count(),
                    $records->where('status', 'leave')->count(), $records->where('status', 'wfh')->count(),
                    self::formatMinutes($workedMinutes),
                    self::formatMinutes($workingDays ? (int) round($workedMinutes / $workingDays) : 0),
                    self::formatMinutes((int) $records->sum('overtime_minutes')),
                ];
            })->values()->all();

        return [
            'columns' => [
                'Employee No', 'Name', 'Working Days', 'Present', 'Late', 'Absent', 'Half Day', 'Leave', 'WFH',
                'Total Worked', 'Average / Day', 'Overtime',
            ],
            'rows' => $rows,
        ];
    }

    private function attendanceDetails(array $filters): array
    {
        [$from, $to] = $this->dateRange($filters);
        $rangeRows = $this->attendanceRangeRows($filters, $from, $to);

        if (($filters['view_mode'] ?? 'details') === 'summary') {
            return $this->attendanceDetailsOverview($rangeRows);
        }

        $rows = $rangeRows->map(function (array $row): array {
            /** @var Employee $employee */
            $employee = $row['employee'];
            /** @var Attendance|null $attendance */
            $attendance = $row['attendance'];

            return [
                $row['date'],
                $employee->employee_number,
                $employee->name,
                $employee->department?->name,
                $employee->branch?->name,
                $employee->shift?->name,
                $attendance?->check_in ? TimezoneDateTime::forDisplay($attendance->check_in, business_timezone())->format('H:i') : null,
                $attendance?->check_out ? TimezoneDateTime::forDisplay($attendance->check_out, business_timezone())->format('H:i') : null,
                self::formatMinutes((int) ($attendance?->worked_minutes ?? 0)),
                (int) ($attendance?->late_minutes ?? 0),
                self::formatMinutes((int) ($attendance?->overtime_minutes ?? 0)),
                $row['status_label'] ? self::humanizeType($row['status_label']) : self::humanizeType($row['status']),
            ];
        })->all();

        return [
            'layout' => 'attendance_details',
            'columns' => [
                'Date', 'Employee No', 'Name', 'Department', 'Work Location', 'Shift',
                'Check In', 'Check Out', 'Worked', 'Late Minutes', 'Overtime', 'Status',
            ],
            'rows' => $rows,
        ];
    }

    private function attendanceRangeRows(array $filters, string $from, string $to): Collection
    {
        $employees = $this->baseEmployeeQuery($filters)
            ->with('shift:id,name,weekend_days')
            ->when(
                empty($filters['status']) && empty($filters['employee_id']),
                fn ($query) => $query->whereIn('status', ['active', 'probation', 'on_notice']),
            )
            ->orderBy('name')
            ->get();

        return $this->attendance->dateRangeDetails($employees, $from, $to);
    }

    private function attendanceDetailsOverview(Collection $rangeRows): array
    {
        $rows = $rangeRows
            ->groupBy(fn (array $row): int => $row['employee']->id)
            ->map(function (Collection $employeeRows): array {
                /** @var Employee $employee */
                $employee = $employeeRows->first()['employee'];
                $statusCounts = $employeeRows->countBy('status');
                $lateDays = $employeeRows->filter(fn (array $row): bool => (
                    $row['status'] === 'late' || (int) ($row['attendance']?->late_minutes ?? 0) > 0
                ))->count();

                return [
                    $employee->employee_number,
                    $employee->name,
                    $employee->department?->name,
                    $employee->branch?->name,
                    (int) ($statusCounts['present'] ?? 0),
                    $lateDays,
                    (int) ($statusCounts['absent'] ?? 0),
                    (int) ($statusCounts['half_day'] ?? 0),
                    (int) ($statusCounts['wfh'] ?? 0),
                    (int) ($statusCounts['leave'] ?? 0),
                    (int) ($statusCounts['holiday'] ?? 0),
                    (int) ($statusCounts['week_off'] ?? 0),
                    (int) ($statusCounts['not_marked'] ?? 0),
                    self::formatMinutes((int) $employeeRows->sum(fn (array $row): int => (int) ($row['attendance']?->worked_minutes ?? 0))),
                    self::formatMinutes((int) $employeeRows->sum(fn (array $row): int => (int) ($row['attendance']?->overtime_minutes ?? 0))),
                ];
            })
            ->values()
            ->all();

        return [
            'layout' => 'attendance_overview',
            'columns' => [
                'Employee No', 'Name', 'Department', 'Work Location', 'Present', 'Late', 'Absent', 'Half Day',
                'WFH', 'Leave', 'Holiday', 'Week Off', 'Not Marked', 'Total Worked', 'Overtime',
            ],
            'rows' => $rows,
        ];
    }

    private function lateAbsence(array $filters): array
    {
        [$from, $to] = $this->dateRange($filters);
        $employeeIds = $this->baseEmployeeQuery($filters)->pluck('id');

        $rows = Attendance::query()
            ->whereIn('employee_id', $employeeIds)
            ->between($from, $to)
            ->with('employee:id,name,employee_number')
            ->get()
            ->groupBy('employee_id')
            ->map(function ($records) {
                $employee = $records->first()->employee;

                return [
                    $employee?->employee_number, $employee?->name,
                    $this->lateDays($records), $records->sum('late_minutes'),
                    $records->where('status', 'absent')->count(),
                ];
            })->values()->all();

        return ['columns' => ['Employee No', 'Name', 'Late Days', 'Total Late Minutes', 'Absent Days'], 'rows' => $rows];
    }

    private function lateDays($records): int
    {
        return $records->filter(fn (Attendance $attendance) => $attendance->status === 'late' || $attendance->late_minutes > 0)->count();
    }

    private function leaveSummary(array $filters): array
    {
        $employeeIds = $this->baseEmployeeQuery($filters)->pluck('id');

        $requests = LeaveRequest::query()
            ->whereIn('employee_id', $employeeIds)
            ->where('status', 'approved')
            ->when($filters['date_from'] ?? null, fn ($q, $d) => $q->where('start_date', '>=', $d))
            ->when($filters['date_to'] ?? null, fn ($q, $d) => $q->where('end_date', '<=', $d))
            ->with(['employee:id,name,employee_number', 'leaveType:id,name'])
            ->get();

        $rows = $requests->groupBy(fn ($r) => $r->employee_id.'-'.$r->leave_type_id)->map(function ($group) {
            $first = $group->first();

            return [$first->employee?->employee_number, $first->employee?->name, $first->leaveType?->name, $group->sum('days')];
        })->values()->all();

        return ['columns' => ['Employee No', 'Name', 'Leave Type', 'Days Taken'], 'rows' => $rows];
    }

    private function leaveBalance(array $filters): array
    {
        $year = (int) ($filters['year'] ?? now(business_timezone())->year);
        $employeeIds = $this->baseEmployeeQuery($filters)->pluck('id');

        $balances = LeaveBalance::query()
            ->whereIn('employee_id', $employeeIds)
            ->where('year', $year)
            ->with(['employee:id,name,employee_number', 'leaveType:id,name'])
            ->get();

        return [
            'columns' => ['Employee No', 'Name', 'Leave Type', 'Allocated', 'Carried Forward', 'Used', 'Remaining'],
            'rows' => $balances->map(fn (LeaveBalance $b) => [
                $b->employee?->employee_number, $b->employee?->name, $b->leaveType?->name, $b->allocated, $b->carried_forward, $b->used, $b->remaining,
            ])->all(),
        ];
    }

    private function payrollSummary(array $filters): array
    {
        $runs = $this->payrollRunQuery($filters)
            ->when(array_key_exists('_payroll_run_ids', $filters), fn ($query) => $query->whereIn('id', $filters['_payroll_run_ids']))
            ->orderByDesc('year')->orderByDesc('month')
            ->withCount('items')
            ->get();

        return [
            'columns' => ['Period', 'Employees', 'Total Gross', 'Total Deductions', 'Total Net', 'Status'],
            'rows' => $runs->map(fn (PayrollRun $r) => [
                Carbon::create($r->year, $r->month, 1)->format('F Y'),
                $r->items_count,
                format_currency($r->total_gross),
                format_currency($r->total_deductions),
                format_currency($r->total_net),
                $r->status,
            ])->all(),
        ];
    }

    private function salaryPayment(array $filters): array
    {
        $employeeIds = $this->baseEmployeeQuery($filters)->pluck('id');

        $items = PayrollItem::query()
            ->whereIn('employee_id', $employeeIds)
            ->whereHas('run', fn ($query) => $this->applyPayrollPeriod($query->where('status', 'paid'), $filters))
            ->with(['employee:id,name,employee_number', 'run:id,month,year,paid_at'])
            ->get();

        return [
            'columns' => ['Employee No', 'Name', 'Period', 'Net Salary', 'Paid At'],
            'rows' => $items->map(fn (PayrollItem $item) => [
                $item->employee?->employee_number, $item->employee?->name,
                Carbon::create($item->run->year, $item->run->month, 1)->format('F Y'), $item->net_salary, $item->run->paid_at?->toDateString(),
            ])->all(),
        ];
    }

    private function overtime(array $filters): array
    {
        [$from, $to] = $this->dateRange($filters);
        $employeeIds = $this->baseEmployeeQuery($filters)->pluck('id');

        $rows = Attendance::query()
            ->whereIn('employee_id', $employeeIds)
            ->between($from, $to)
            ->where('overtime_minutes', '>', 0)
            ->with('employee:id,name,employee_number')
            ->get()
            ->groupBy('employee_id')
            ->map(function ($records) {
                $employee = $records->first()->employee;

                return [$employee?->employee_number, $employee?->name, round($records->sum('overtime_minutes') / 60, 1)];
            })->values()->all();

        return ['columns' => ['Employee No', 'Name', 'Overtime Hours'], 'rows' => $rows];
    }

    private function requestSummary(array $filters): array
    {
        $rows = [];
        foreach (['leave' => LeaveRequest::class, 'attendance_correction' => AttendanceCorrection::class, 'salary_advance' => SalaryAdvance::class] as $type => $model) {
            $counts = $model::query()->whereIn('employee_id', $this->baseEmployeeQuery($filters)->select('id'))
                ->select('status')->selectRaw('COUNT(*) as total')->groupBy('status')->pluck('total', 'status');
            if ($counts->sum() > 0) {
                $rows[] = [self::humanizeType($type), (int) ($counts['pending'] ?? 0) + (int) ($counts['manager_approved'] ?? 0), (int) ($counts['approved'] ?? 0), (int) ($counts['rejected'] ?? 0), (int) $counts->sum()];
            }
        }

        return ['columns' => ['Request Type', 'Pending', 'Approved', 'Rejected', 'Total'], 'rows' => $rows];
    }

    private function payrollRunQuery(array $filters): Builder
    {
        return $this->applyPayrollPeriod(PayrollRun::query(), $filters);
    }

    private function applyPayrollPeriod(Builder $query, array $filters): Builder
    {
        if (empty($filters['date_from']) && empty($filters['date_to'])) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($filters): void {
            $query->where(fn (Builder $period) => $period->whereNotNull('period_start')->whereNotNull('period_end')
                ->when($filters['date_from'] ?? null, fn ($q, $date) => $q->whereDate('period_end', '>=', $date))
                ->when($filters['date_to'] ?? null, fn ($q, $date) => $q->whereDate('period_start', '<=', $date)))
                ->orWhere(fn (Builder $monthly) => $monthly->where(fn ($q) => $q->whereNull('period_start')->orWhereNull('period_end'))
                    ->when($filters['date_from'] ?? null, fn ($q, $date) => $q->whereRaw('(year * 100 + month) >= ?', [(int) Carbon::parse($date)->format('Ym')]))
                    ->when($filters['date_to'] ?? null, fn ($q, $date) => $q->whereRaw('(year * 100 + month) <= ?', [(int) Carbon::parse($date)->format('Ym')])));
        });
    }

    private function reportEmployeeQuery(string $type, array $filters): Builder
    {
        $query = $this->baseEmployeeQuery($filters);
        if ($type === 'new_joiners' || $type === 'resignation_termination') {
            $column = $type === 'new_joiners' ? 'joining_date' : 'resigned_at';
            if ($type === 'resignation_termination') {
                $query->whereIn('status', ['resigned', 'terminated']);
            }

            return $query->when($filters['date_from'] ?? null, fn ($q, $date) => $q->where($column, '>=', $date))
                ->when($filters['date_to'] ?? null, fn ($q, $date) => $q->where($column, '<=', $date));
        }
        if ($type === 'attendance_details') {
            return $query->when(empty($filters['status']) && empty($filters['employee_id']), fn ($q) => $q->whereIn('status', ['active', 'probation', 'on_notice']));
        }
        if (in_array($type, ['attendance_summary', 'late_absence', 'overtime'], true)) {
            [$from, $to] = $this->dateRange($filters);
            $attendance = Attendance::query()->select('employee_id')->between($from, $to)
                ->when($type === 'overtime', fn ($q) => $q->where('overtime_minutes', '>', 0));

            return $query->whereIn('id', $attendance);
        }
        if ($type === 'leave_summary') {
            return $query->whereIn('id', LeaveRequest::query()->select('employee_id')->where('status', 'approved')
                ->when($filters['date_from'] ?? null, fn ($q, $date) => $q->where('start_date', '>=', $date))
                ->when($filters['date_to'] ?? null, fn ($q, $date) => $q->where('end_date', '<=', $date)));
        }
        if ($type === 'leave_balance') {
            return $query->whereIn('id', LeaveBalance::query()->select('employee_id')->where('year', $filters['year'] ?? now(business_timezone())->year));
        }
        if ($type === 'salary_payment') {
            return $query->whereIn('id', PayrollItem::query()->select('employee_id')
                ->whereHas('run', fn ($q) => $this->applyPayrollPeriod($q->where('status', 'paid'), $filters)));
        }

        return $query;
    }

    private static function humanizeType(string $type): string
    {
        return match ($type) {
            'leave' => 'Leave', 'attendance_correction' => 'Attendance Correction', 'salary_advance' => 'Salary Advance',
            'wfh' => 'WFH', 'week_off' => 'Week Off', 'not_marked' => 'Not Marked', 'half_day' => 'Half Day',
            default => ucwords(str_replace('_', ' ', $type)),
        };
    }

    private static function formatMinutes(int $minutes): string
    {
        return sprintf('%dh %02dm', intdiv(max(0, $minutes), 60), max(0, $minutes) % 60);
    }

    private function dateRange(array $filters): array
    {
        $from = $filters['date_from'] ?? now(business_timezone())->startOfMonth()->toDateString();
        $to = $filters['date_to'] ?? now(business_timezone())->endOfMonth()->toDateString();

        return [$from, $to];
    }
}
