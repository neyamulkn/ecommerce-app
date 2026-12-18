<?php

namespace Modules\HRM\Services;

use Modules\HRM\Models\AttendanceCorrection;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Models\SalaryAdvance;

class RequestService
{
    private const TYPES = ['leave', 'attendance_correction', 'salary_advance'];

    /**
     * Aggregates leave requests, attendance corrections, and salary advances
     * into one normalized, sortable inbox so admins don't have to check three
     * separate pages for pending approvals.
     */
    public function list(array $filters = []): array
    {
        $type = $filters['type'] ?? null;
        $status = $filters['status'] ?? null;
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = min(100, max(1, (int) ($filters['per_page'] ?? 15)));
        $candidateLimit = $page * $perPage;
        $rows = collect();
        $total = 0;

        if (! $type || $type === 'leave') {
            [$leaveRows, $leaveTotal] = $this->leaveRows($status, $filters, $candidateLimit);
            $rows = $rows->merge($leaveRows);
            $total += $leaveTotal;
        }

        if (! $type || $type === 'attendance_correction') {
            [$correctionRows, $correctionTotal] = $this->correctionRows($status, $filters, $candidateLimit);
            $rows = $rows->merge($correctionRows);
            $total += $correctionTotal;
        }

        if (! $type || $type === 'salary_advance') {
            [$advanceRows, $advanceTotal] = $this->advanceRows($status, $filters, $candidateLimit);
            $rows = $rows->merge($advanceRows);
            $total += $advanceTotal;
        }

        $sorted = $rows->sortByDesc('created_at')->values();

        return [
            'data' => $sorted->slice(($page - 1) * $perPage, $perPage)->values(),
            'current_page' => $page,
            'last_page' => (int) max(1, ceil($total / $perPage)),
            'total' => $total,
        ];
    }

    public function pendingCount(): int
    {
        return LeaveRequest::whereIn('status', ['pending', 'manager_approved'])->count()
            + AttendanceCorrection::where('status', 'pending')->count()
            + SalaryAdvance::where('status', 'pending')->count();
    }

    private function leaveRows(?string $status, array $filters, int $limit): array
    {
        $query = LeaveRequest::query()
            ->with(['employee:id,user_id,name,employee_number,department_id', 'employee.department:id,name', 'leaveType:id,name', 'approver:id,name', 'manager:id,name', 'cancelledBy:id,name'])
            ->when($status, fn ($q, $s) => $q->where('status', $s))
            ->when($filters['employee_id'] ?? null, fn ($q, $id) => $q->where('employee_id', $id))
            ->when($filters['department_id'] ?? null, fn ($q, $id) => $q->whereHas('employee', fn ($eq) => $eq->where('department_id', $id)));
        $total = (clone $query)->count();
        $rows = $query->latest('created_at')
            ->limit($limit)
            ->get()
            ->map(fn (LeaveRequest $request) => [
                'type' => 'leave',
                'id' => $request->id,
                'employee' => $request->employee,
                'status' => $request->status,
                'manager_id' => $request->manager_id,
                'requires_manager_step' => $request->requires_manager_step,
                'half_day' => $request->half_day,
                'half_day_period' => $request->half_day_period,
                'stage' => $this->leaveStageLabel($request),
                'title' => $request->leaveType?->name.' Leave',
                'summary' => "{$request->start_date->toDateString()} to {$request->end_date->toDateString()} · {$request->days} day(s)".($request->half_day ? ' · '.($request->half_day_period === 'second_half' ? 'Second Half' : 'First Half') : ''),
                'reason' => $request->reason,
                'attachment_url' => $request->attachment_url,
                'approver' => $request->status === 'manager_approved' ? $request->manager : $request->approver,
                'comment' => $request->status === 'manager_approved' ? $request->manager_comment : $request->approval_comment,
                'cancelled_by' => $request->cancelledBy,
                'cancellation_reason' => $request->cancellation_reason,
                'cancelled_at' => $request->cancelled_at,
                'created_at' => $request->created_at,
            ]);

        return [$rows, $total];
    }

    private function leaveStageLabel(LeaveRequest $request): ?string
    {
        if ($request->status === 'pending' && $request->requires_manager_step) {
            return 'Awaiting manager: '.($request->manager?->name ?? 'unassigned');
        }

        if ($request->status === 'manager_approved') {
            return 'Awaiting HR approval';
        }

        return null;
    }

    private function correctionRows(?string $status, array $filters, int $limit): array
    {
        $query = AttendanceCorrection::query()
            ->with(['employee:id,name,employee_number,department_id', 'employee.department:id,name', 'reviewedBy:id,name'])
            ->when($status, fn ($q, $s) => $q->where('status', $s))
            ->when($filters['employee_id'] ?? null, fn ($q, $id) => $q->where('employee_id', $id))
            ->when($filters['department_id'] ?? null, fn ($q, $id) => $q->whereHas('employee', fn ($eq) => $eq->where('department_id', $id)));
        $total = (clone $query)->count();
        $rows = $query->latest('created_at')
            ->limit($limit)
            ->get()
            ->map(fn (AttendanceCorrection $correction) => [
                'type' => 'attendance_correction',
                'id' => $correction->id,
                'employee' => $correction->employee,
                'status' => $correction->status,
                'title' => 'Attendance Correction',
                'summary' => $correction->date->toDateString().($correction->requested_status ? ' → '.str_replace('_', ' ', $correction->requested_status) : ''),
                'requested_check_in' => $correction->requested_check_in,
                'requested_check_out' => $correction->requested_check_out,
                'reason' => $correction->reason,
                'attachment_url' => $correction->attachment_url,
                'approver' => $correction->reviewedBy,
                'comment' => $correction->reviewer_comment,
                'created_at' => $correction->created_at,
            ]);

        return [$rows, $total];
    }

    private function advanceRows(?string $status, array $filters, int $limit): array
    {
        $query = SalaryAdvance::query()
            ->with(['employee:id,name,employee_number,department_id', 'employee.department:id,name', 'approvedBy:id,name'])
            ->when($status, fn ($q, $s) => $q->where('status', $s))
            ->when($filters['employee_id'] ?? null, fn ($q, $id) => $q->where('employee_id', $id))
            ->when($filters['department_id'] ?? null, fn ($q, $id) => $q->whereHas('employee', fn ($eq) => $eq->where('department_id', $id)));
        $total = (clone $query)->count();
        $rows = $query->latest('created_at')
            ->limit($limit)
            ->get()
            ->map(fn (SalaryAdvance $advance) => [
                'type' => 'salary_advance',
                'id' => $advance->id,
                'employee' => $advance->employee,
                'status' => $advance->status,
                'title' => 'Salary Advance',
                'summary' => "Amount: {$advance->amount}",
                'reason' => $advance->reason,
                'approver' => $advance->approvedBy,
                'comment' => null,
                'created_at' => $advance->created_at,
            ]);

        return [$rows, $total];
    }
}
