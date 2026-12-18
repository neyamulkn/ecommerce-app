<?php

namespace Modules\HRM\Services;

use App\Models\InstalledPackage;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\Holiday;
use Modules\HRM\Models\LeaveBalance;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Models\LeaveType;
use RuntimeException;

class LeaveService
{
    public function __construct(
        private readonly AttendanceService $attendance,
        private readonly HRMNotificationService $hrmNotifications,
    ) {}

    public function balancesFor(Employee $employee, int $year): Collection
    {
        LeaveType::query()->active()->get()->each(fn (LeaveType $type) => $this->ensureBalance($employee, $type, $year));

        return $employee->leaveBalances()->with('leaveType')->where('year', $year)->get();
    }

    public function balanceGroupsFor(Collection $employees, int $year): Collection
    {
        $employeeIds = $employees->pluck('id')->filter()->values();

        if ($employeeIds->isEmpty()) {
            return collect();
        }

        $leaveTypes = LeaveType::query()->active()->get();
        $existing = LeaveBalance::query()
            ->whereIn('employee_id', $employeeIds)
            ->where('year', $year)
            ->get()
            ->keyBy(fn (LeaveBalance $balance): string => "{$balance->employee_id}:{$balance->leave_type_id}");
        $previous = LeaveBalance::query()
            ->whereIn('employee_id', $employeeIds)
            ->where('year', $year - 1)
            ->get()
            ->keyBy(fn (LeaveBalance $balance): string => "{$balance->employee_id}:{$balance->leave_type_id}");
        $timestamp = now();
        $rows = [];

        foreach ($employees as $employee) {
            foreach ($leaveTypes as $leaveType) {
                $key = "{$employee->id}:{$leaveType->id}";

                if ($existing->has($key)) {
                    continue;
                }

                $previousRemaining = max(0, (float) ($previous->get($key)?->remaining ?? 0));
                $rows[] = [
                    'employee_id' => $employee->id,
                    'leave_type_id' => $leaveType->id,
                    'year' => $year,
                    'allocated' => $leaveType->annual_days,
                    'used' => 0,
                    'carried_forward' => min((float) $leaveType->carry_forward_max, $previousRemaining),
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ];
            }
        }

        if ($rows !== []) {
            DB::table('hrm_leave_balances')->insertOrIgnore($rows);
        }

        $balances = LeaveBalance::query()
            ->with('leaveType')
            ->whereIn('employee_id', $employeeIds)
            ->where('year', $year)
            ->get()
            ->groupBy('employee_id');

        return $employees->map(fn (Employee $employee): array => [
            'employee' => $employee,
            'balances' => $balances->get($employee->id, collect())->values(),
        ])->values();
    }

    public function ensureBalance(Employee $employee, LeaveType $leaveType, int $year): LeaveBalance
    {
        $carriedForward = 0.0;
        $carryForwardMax = (float) $leaveType->carry_forward_max;

        if ($carryForwardMax > 0) {
            $previousBalance = LeaveBalance::query()
                ->where('employee_id', $employee->id)
                ->where('leave_type_id', $leaveType->id)
                ->where('year', $year - 1)
                ->first();
            $carriedForward = min($carryForwardMax, max(0, (float) ($previousBalance?->remaining ?? 0)));
        }

        return LeaveBalance::firstOrCreate(
            ['employee_id' => $employee->id, 'leave_type_id' => $leaveType->id, 'year' => $year],
            ['allocated' => $leaveType->annual_days, 'used' => 0, 'carried_forward' => $carriedForward]
        );
    }

    public function calculateDays(Employee $employee, string $start, string $end, bool $halfDay): float
    {
        $days = $this->workingDates($employee, $start, $end)->count();

        if ($days === 0) {
            return 0;
        }

        return $halfDay ? max(0.5, $days - 0.5) : (float) $days;
    }

    public function overlapping(Employee $employee, string $start, string $end, ?int $excludingId = null): Collection
    {
        return $employee->leaveRequests()
            ->activeStatus()
            ->overlapping($start, $end)
            ->when($excludingId, fn ($q, $id) => $q->whereKeyNot($id))
            ->get();
    }

    /**
     * True when this leave request needs an attachment before it can be
     * submitted, per settings.leave.require_attachment_after_days.
     */
    public function attachmentRequired(Employee $employee, string $start, string $end, bool $halfDay): bool
    {
        $threshold = (int) ($this->settings()['leave']['require_attachment_after_days'] ?? 0);

        if ($threshold <= 0) {
            return false;
        }

        return $this->calculateDays($employee, $start, $end, $halfDay) > $threshold;
    }

    /**
     * @throws RuntimeException when the request overlaps existing leave or exceeds balance.
     */
    public function request(Employee $employee, array $data, ?User $actor = null): LeaveRequest
    {
        return DB::transaction(function () use ($employee, $data, $actor): LeaveRequest {
            Employee::query()->whereKey($employee->id)->lockForUpdate()->firstOrFail();

            return $this->createRequest($employee, $data, $actor);
        });
    }

    private function createRequest(Employee $employee, array $data, ?User $actor): LeaveRequest
    {
        if ($this->overlapping($employee, $data['start_date'], $data['end_date'])->isNotEmpty()) {
            throw new RuntimeException('This employee already has a leave request overlapping these dates.');
        }

        $leaveType = LeaveType::query()->active()->find($data['leave_type_id']);

        if (! $leaveType) {
            throw new RuntimeException('The selected leave type is inactive or unavailable.');
        }
        $halfDay = (bool) ($data['half_day'] ?? false);
        $days = $this->calculateDays($employee, $data['start_date'], $data['end_date'], $halfDay);

        if ($days <= 0) {
            throw new RuntimeException('The selected dates contain no working days for this employee.');
        }

        if ($halfDay && $data['start_date'] !== $data['end_date']) {
            throw new RuntimeException('Half-day leave must start and end on the same working day.');
        }

        if ($leaveType->annual_days > 0) {
            foreach ($this->workingDaysByYear($employee, $data['start_date'], $data['end_date'], $halfDay) as $year => $requestedDays) {
                $balance = $this->ensureBalance($employee, $leaveType, (int) $year);

                if ($balance->remaining < $requestedDays) {
                    throw new RuntimeException("Insufficient {$leaveType->name} balance for {$year}: {$balance->remaining} day(s) remaining, {$requestedDays} requested.");
                }
            }
        }

        [$managerId, $requiresManagerStep, $managerStepIsFinal] = $this->resolveManagerStep($employee);

        $leaveRequest = $employee->leaveRequests()->create([
            'leave_type_id' => $leaveType->id,
            'manager_id' => $managerId,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'half_day' => $data['half_day'] ?? false,
            'half_day_period' => $halfDay ? ($data['half_day_period'] ?? 'first_half') : null,
            'days' => $days,
            'reason' => $data['reason'] ?? null,
            'attachment' => $data['attachment'] ?? null,
            'status' => 'pending',
            'requires_manager_step' => $requiresManagerStep,
            'manager_step_is_final' => $managerStepIsFinal,
        ]);

        // An HR/admin user filing this leave on someone else's behalf is
        // already the authority the approval workflow exists to obtain — the
        // record IS the decision. Skip the manager/HR chain entirely so it
        // doesn't sit in "Pending" waiting for a sign-off that already
        // happened. A self-filed request (employee submitting their own,
        // or anyone without approval rights) still goes through normally.
        $autoApprove = $actor
            && $actor->id !== $employee->user_id
            && ($actor->isSuperAdmin() || $actor->hasPermission('hrm-leave-approve'));

        if ($autoApprove) {
            return $this->finalizeApproval(
                $leaveRequest->load(['employee', 'leaveType']),
                $actor->id,
                'Auto-approved: submitted directly by HR/Admin on behalf of the employee.',
            );
        }

        $this->notifySubmitted($leaveRequest->load(['employee', 'leaveType']));

        return $leaveRequest;
    }

    /**
     * Single entry point for approving a leave request. Dispatches to the
     * manager step or the final step automatically based on where the
     * request currently sits and how settings.leave.approval_flow routed it
     * at submission time — callers never need to know which stage it's on.
     *
     * @throws RuntimeException
     */
    public function approve(LeaveRequest $leaveRequest, User $approver, ?string $comment): LeaveRequest
    {
        return DB::transaction(function () use ($leaveRequest, $approver, $comment): LeaveRequest {
            $lockedRequest = LeaveRequest::query()->whereKey($leaveRequest->id)->lockForUpdate()->firstOrFail();
            $lockedRequest->load(['employee.shift', 'leaveType']);

            if (! in_array($lockedRequest->status, ['pending', 'manager_approved'], true)) {
                throw new RuntimeException('This leave request has already been decided.');
            }

            $this->authorizeDecision($lockedRequest, $approver);

            if ($lockedRequest->requires_manager_step && $lockedRequest->status === 'pending' && ! $lockedRequest->manager_step_is_final) {
                return $this->approveAsManager($lockedRequest, $approver->id, $comment);
            }

            return $this->finalizeApproval($lockedRequest, $approver->id, $comment, $lockedRequest->manager_step_is_final && $lockedRequest->status === 'pending');
        });
    }

    /**
     * The manager-level decision. Under "Manager, then HR" this hands the
     * request to HR for final sign-off; under "Manager only" this call *is*
     * the final decision. Rejecting always ends the request outright.
     */
    public function approveAsManager(LeaveRequest $leaveRequest, ?int $actorId, ?string $comment): LeaveRequest
    {
        if ($leaveRequest->manager_step_is_final) {
            return $this->finalizeApproval($leaveRequest, $actorId, $comment, isManagerDecision: true);
        }

        $leaveRequest->update([
            'status' => 'manager_approved',
            'manager_decided_at' => now(),
            'manager_comment' => $comment,
        ]);

        $this->notifyManagerApproved($leaveRequest->refresh()->load(['employee', 'leaveType']));

        return $leaveRequest->refresh();
    }

    private function finalizeApproval(LeaveRequest $leaveRequest, ?int $approverId, ?string $comment, bool $isManagerDecision = false): LeaveRequest
    {
        if ($leaveRequest->leaveType->annual_days > 0) {
            $daysByYear = $this->workingDaysByYear(
                $leaveRequest->employee,
                $leaveRequest->start_date->toDateString(),
                $leaveRequest->end_date->toDateString(),
                $leaveRequest->half_day,
            );

            foreach ($daysByYear as $year => $days) {
                $balance = LeaveBalance::query()
                    ->where('employee_id', $leaveRequest->employee_id)
                    ->where('leave_type_id', $leaveRequest->leave_type_id)
                    ->where('year', $year)
                    ->lockForUpdate()
                    ->first() ?? $this->ensureBalance($leaveRequest->employee, $leaveRequest->leaveType, (int) $year);

                if ($balance->remaining < $days) {
                    throw new RuntimeException("Insufficient {$leaveRequest->leaveType->name} balance for {$year}.");
                }

                $balance->increment('used', $days);
            }
        }

        $updates = [
            'status' => 'approved',
            'approver_id' => $approverId,
            'approval_comment' => $comment,
            'decided_at' => now(),
        ];

        if ($isManagerDecision) {
            $updates['manager_decided_at'] = now();
            $updates['manager_comment'] = $comment;
        }

        $leaveRequest->update($updates);

        $this->markAttendanceForLeave($leaveRequest);
        $this->notifyDecided($leaveRequest->refresh()->load(['employee', 'leaveType', 'manager']), approved: true);

        return $leaveRequest->refresh();
    }

    public function reject(LeaveRequest $leaveRequest, User $approver, ?string $comment): LeaveRequest
    {
        return DB::transaction(function () use ($leaveRequest, $approver, $comment): LeaveRequest {
            $lockedRequest = LeaveRequest::query()->whereKey($leaveRequest->id)->lockForUpdate()->firstOrFail();

            if (! in_array($lockedRequest->status, ['pending', 'manager_approved'], true)) {
                throw new RuntimeException('This leave request has already been decided.');
            }

            $this->authorizeDecision($lockedRequest, $approver);
            $isManagerStage = $lockedRequest->requires_manager_step && $lockedRequest->status === 'pending';

            $updates = [
                'status' => 'rejected',
                'approver_id' => $approver->id,
                'approval_comment' => $comment,
                'decided_at' => now(),
            ];

            if ($isManagerStage) {
                $updates['manager_decided_at'] = now();
                $updates['manager_comment'] = $comment;
            }

            $lockedRequest->update($updates);
            $this->notifyDecided($lockedRequest->refresh()->load(['employee', 'leaveType', 'manager']), approved: false);

            return $lockedRequest->refresh();
        });
    }

    public function calendar(string $start, string $end, array $filters = []): Collection
    {
        return LeaveRequest::query()
            ->where('status', 'approved')
            ->overlapping($start, $end)
            ->with(['employee:id,name,employee_number,department_id,branch_id', 'employee.department:id,name', 'leaveType:id,name,is_paid'])
            ->when($filters['employee_id'] ?? null, fn ($q, $v) => $q->where('employee_id', $v))
            ->when($filters['department_id'] ?? null, fn ($q, $v) => $q->whereHas('employee', fn ($eq) => $eq->where('department_id', $v)))
            ->when($filters['branch_id'] ?? null, fn ($q, $v) => $q->whereHas('employee', fn ($eq) => $eq->where('branch_id', $v)))
            ->get();
    }

    public function cancel(LeaveRequest $leaveRequest, User $actor, string $reason): LeaveRequest
    {
        return DB::transaction(function () use ($leaveRequest, $actor, $reason): LeaveRequest {
            $lockedRequest = LeaveRequest::query()->whereKey($leaveRequest->id)->lockForUpdate()->firstOrFail();
            $lockedRequest->load(['employee.shift', 'leaveType']);

            if (! in_array($lockedRequest->status, ['pending', 'manager_approved', 'approved'], true)) {
                throw new RuntimeException('Only a pending or approved leave request can be withdrawn or cancelled.');
            }

            $isEmployeeWithdrawal = $lockedRequest->employee->user_id === $actor->id
                && in_array($lockedRequest->status, ['pending', 'manager_approved'], true);
            $isHrApprover = $actor->isSuperAdmin() || $actor->hasPermission('hrm-leave-approve');

            if (! $isEmployeeWithdrawal && ! $isHrApprover) {
                throw new AuthorizationException('Only the employee can withdraw a pending request, or an authorized HR approver can cancel it.');
            }

            if ($lockedRequest->status === 'approved') {
                $this->restoreApprovedLeaveBalance($lockedRequest);
                $this->attendance->restoreCancelledLeave($lockedRequest);
            }

            $lockedRequest->update([
                'status' => $isEmployeeWithdrawal ? 'withdrawn' : 'cancelled',
                'cancelled_by' => $actor->id,
                'cancelled_at' => now(),
                'cancellation_reason' => $reason,
            ]);

            $this->notifyCancelled($lockedRequest->refresh()->load(['employee', 'leaveType']), $isEmployeeWithdrawal);

            return $lockedRequest->refresh();
        });
    }

    /**
     * @throws AuthorizationException
     */
    private function authorizeDecision(LeaveRequest $leaveRequest, User $approver): void
    {
        if ($approver->isSuperAdmin()) {
            return;
        }

        $isManagerStage = $leaveRequest->requires_manager_step && $leaveRequest->status === 'pending';

        if ($isManagerStage && $leaveRequest->manager_id !== $approver->id) {
            throw new AuthorizationException('Only this employee\'s reporting manager can complete the manager approval step.');
        }

        if (! $isManagerStage && ! $approver->hasPermission('hrm-leave-approve')) {
            throw new AuthorizationException('Only an authorized HR approver can complete this approval step.');
        }
    }

    private function workingDaysByYear(Employee $employee, string $start, string $end, bool $halfDay): array
    {
        $daysByYear = $this->workingDates($employee, $start, $end)
            ->countBy(fn (string $date): int => (int) Carbon::parse($date)->year)
            ->map(fn (int $days): float => (float) $days)
            ->all();

        if ($halfDay && $daysByYear !== []) {
            $firstYear = array_key_first($daysByYear);
            $daysByYear[$firstYear] = max(0.5, $daysByYear[$firstYear] - 0.5);
        }

        return $daysByYear;
    }

    private function workingDates(Employee $employee, string $start, string $end): Collection
    {
        $startDate = Carbon::parse($start)->startOfDay();
        $endDate = Carbon::parse($end)->startOfDay();
        $holidayDates = $this->holidayDates($employee, $startDate, $endDate);
        $dates = collect();
        $cursor = $startDate->copy();

        while ($cursor->lessThanOrEqualTo($endDate)) {
            $date = $cursor->toDateString();

            if ($this->attendance->isWorkingDayForEmployee($employee, $date) && ! $holidayDates->has($date)) {
                $dates->push($date);
            }

            $cursor->addDay();
        }

        return $dates;
    }

    private function holidayDates(Employee $employee, Carbon $start, Carbon $end): Collection
    {
        $holidays = Holiday::query()
            ->where('is_optional', false)
            ->where(fn ($query) => $query->whereNull('branch_id')->orWhere('branch_id', $employee->branch_id))
            ->get();
        $dates = collect();

        foreach ($holidays as $holiday) {
            $spanDays = $holiday->date->diffInDays($holiday->end_date ?? $holiday->date);
            $years = $holiday->is_recurring
                ? range($start->year, $end->year)
                : [(int) $holiday->date->year];

            foreach ($years as $year) {
                $holidayStart = $holiday->is_recurring ? $holiday->date->copy()->year($year) : $holiday->date->copy();
                $holidayEnd = $holidayStart->copy()->addDays($spanDays);
                $cursor = $holidayStart->copy();

                while ($cursor->lessThanOrEqualTo($holidayEnd)) {
                    if ($cursor->betweenIncluded($start, $end)) {
                        $dates->put($cursor->toDateString(), true);
                    }

                    $cursor->addDay();
                }
            }
        }

        return $dates;
    }

    /**
     * @return array{0: ?int, 1: bool, 2: bool} [manager_user_id, requires_manager_step, manager_step_is_final]
     */
    private function resolveManagerStep(Employee $employee): array
    {
        $flow = $this->settings()['leave']['approval_flow'] ?? 'hr_only';

        if (! in_array($flow, ['manager_only', 'manager_then_hr'], true)) {
            return [null, false, false];
        }

        $managerUserId = $employee->reportingManager?->user_id;

        if (! $managerUserId) {
            // No manager on file for this employee — fall back to HR-only
            // rather than stranding the request with no possible approver.
            return [null, false, false];
        }

        return [$managerUserId, true, $flow === 'manager_only'];
    }

    private function markAttendanceForLeave(LeaveRequest $leaveRequest): void
    {
        $employee = $leaveRequest->employee;

        $this->workingDates($employee, $leaveRequest->start_date->toDateString(), $leaveRequest->end_date->toDateString())
            ->each(fn (string $date) => $this->attendance->applyApprovedLeave($employee, $leaveRequest, $date));
    }

    private function restoreApprovedLeaveBalance(LeaveRequest $leaveRequest): void
    {
        if ($leaveRequest->leaveType->annual_days <= 0) {
            return;
        }

        foreach ($this->workingDaysByYear(
            $leaveRequest->employee,
            $leaveRequest->start_date->toDateString(),
            $leaveRequest->end_date->toDateString(),
            $leaveRequest->half_day,
        ) as $year => $days) {
            $balance = LeaveBalance::query()
                ->where('employee_id', $leaveRequest->employee_id)
                ->where('leave_type_id', $leaveRequest->leave_type_id)
                ->where('year', $year)
                ->lockForUpdate()
                ->first();

            if ($balance) {
                $balance->update(['used' => max(0, (float) $balance->used - $days)]);
            }
        }
    }

    private function notifyCancelled(LeaveRequest $leaveRequest, bool $withdrawn): void
    {
        $action = $withdrawn ? 'withdrawn' : 'cancelled';
        $message = "{$leaveRequest->leaveType->name} leave for {$leaveRequest->start_date->toDateString()} to {$leaveRequest->end_date->toDateString()} was {$action}.";

        if ($leaveRequest->employee->user_id) {
            $this->hrmNotifications->notify(
                $leaveRequest->employee->user_id,
                "hrm.leave.{$action}",
                "Leave request {$action}",
                $message,
                $leaveRequest,
                ['route' => '/hrm/requests?type=leave'],
            );
        }

        $this->hrmNotifications->notifyMany(
            $this->hrmNotifications->usersWithPermission('hrm-leave-approve'),
            "hrm.leave.{$action}",
            "Leave request {$action}",
            "{$leaveRequest->employee->name}: {$message}",
            $leaveRequest,
            ['route' => '/hrm/requests?type=leave'],
        );
    }

    private function notifySubmitted(LeaveRequest $leaveRequest): void
    {
        $employeeName = $leaveRequest->employee->name;
        $summary = "{$leaveRequest->leaveType->name} · {$leaveRequest->start_date->toDateString()} to {$leaveRequest->end_date->toDateString()}";

        if ($leaveRequest->requires_manager_step && $leaveRequest->manager_id) {
            $this->hrmNotifications->notify(
                $leaveRequest->manager_id,
                'hrm.leave.submitted',
                'Leave request needs your approval',
                "{$employeeName} requested leave: {$summary}",
                $leaveRequest,
                ['route' => '/hrm/requests?type=leave'],
            );

            return;
        }

        $this->hrmNotifications->notifyMany(
            $this->hrmNotifications->usersWithPermission('hrm-leave-approve'),
            'hrm.leave.submitted',
            'New leave request pending',
            "{$employeeName} requested leave: {$summary}",
            $leaveRequest,
            ['route' => '/hrm/requests?type=leave'],
        );
    }

    private function notifyManagerApproved(LeaveRequest $leaveRequest): void
    {
        $employeeName = $leaveRequest->employee->name;

        $this->hrmNotifications->notifyMany(
            $this->hrmNotifications->usersWithPermission('hrm-leave-approve'),
            'hrm.leave.manager_approved',
            'Leave request awaiting HR approval',
            "{$employeeName}'s leave was approved by their manager and now needs HR sign-off.",
            $leaveRequest,
            ['route' => '/hrm/requests?type=leave'],
        );
    }

    private function notifyDecided(LeaveRequest $leaveRequest, bool $approved): void
    {
        $recipients = array_filter([
            $leaveRequest->employee->user_id,
            $leaveRequest->requires_manager_step ? $leaveRequest->manager_id : null,
        ]);

        if ($recipients === []) {
            return;
        }

        $verb = $approved ? 'approved' : 'rejected';

        $this->hrmNotifications->notifyMany(
            $recipients,
            "hrm.leave.{$verb}",
            "Leave request {$verb}",
            "{$leaveRequest->employee->name}'s {$leaveRequest->leaveType->name} request ({$leaveRequest->start_date->toDateString()} to {$leaveRequest->end_date->toDateString()}) was {$verb}.",
            $leaveRequest,
            ['route' => '/hrm/requests?type=leave'],
        );
    }

    private function settings(): array
    {
        $module = InstalledPackage::query()->where('slug', 'hrm')->first();
        $defaultsPath = base_path('Modules/HRM/Config/settings.php');
        $defaults = is_file($defaultsPath) ? require $defaultsPath : [];

        return array_replace_recursive($defaults, is_array($module?->settings) ? $module->settings : []);
    }
}
