<?php

namespace Modules\HRM\Services;

use App\Contracts\DashboardSummaryProvider;
use App\Models\InstalledPackage;
use App\Models\User;
use Modules\HRM\Models\Attendance;
use Modules\HRM\Models\AttendanceCorrection;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\EmployeeDocument;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Models\PayrollRun;
use Modules\HRM\Models\SalaryAdvance;

class DashboardService implements DashboardSummaryProvider
{
    public function dashboardSummary(User $user): array
    {
        $attendance = Attendance::query()
            ->forDate(now(business_timezone())->toDateString())
            ->selectRaw("SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) as present")
            ->selectRaw("SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent")
            ->selectRaw("SUM(CASE WHEN status = 'leave' THEN 1 ELSE 0 END) as on_leave")
            ->first();

        return [
            'primary' => ['label' => 'Total employees', 'value' => Employee::count()],
            'metrics' => [
                ['label' => 'Present today', 'value' => (int) $attendance->present],
                ['label' => 'Absent today', 'value' => (int) $attendance->absent, 'attention' => (int) $attendance->absent > 0],
                ['label' => 'On leave', 'value' => (int) $attendance->on_leave],
            ],
        ];
    }

    public function summary(): array
    {
        $today = now(business_timezone())->toDateString();
        $monthStart = now(business_timezone())->startOfMonth()->toDateString();
        $monthEnd = now(business_timezone())->endOfMonth()->toDateString();

        $todayAttendance = Attendance::query()->forDate($today)->get()->groupBy('status');

        $currentPayroll = PayrollRun::where('month', now(business_timezone())->month)->where('year', now(business_timezone())->year)->first();

        return [
            'total_employees' => Employee::count(),
            'active_employees' => Employee::where('status', 'active')->count(),
            'present_today' => ($todayAttendance->get('present')?->count() ?? 0) + ($todayAttendance->get('late')?->count() ?? 0),
            'absent_today' => $todayAttendance->get('absent')?->count() ?? 0,
            'late_today' => $todayAttendance->get('late')?->count() ?? 0,
            'on_leave_today' => LeaveRequest::where('status', 'approved')->overlapping($today, $today)->count(),
            'pending_requests' => app(RequestService::class)->pendingCount(),
            'current_month_payroll' => $currentPayroll?->total_net ?? 0,
            'current_month_payroll_status' => $currentPayroll?->status,
            'new_joiners' => Employee::where('joining_date', '>=', $monthStart)->where('joining_date', '<=', $monthEnd)->count(),
            'resigned_employees' => Employee::whereIn('status', ['resigned', 'terminated'])->where('resigned_at', '>=', $monthStart)->where('resigned_at', '<=', $monthEnd)->count(),
        ];
    }

    public function actionRequired(): array
    {
        $settings = $this->settings();
        $probationDays = (int) ($settings['notifications']['probation_expiry_days_before'] ?? 7);
        $contractDays = (int) ($settings['notifications']['contract_expiry_days_before'] ?? 14);
        $documentDays = (int) ($settings['notifications']['document_expiry_days_before'] ?? 14);
        $today = now(business_timezone())->toDateString();

        $missingCheckoutCount = Attendance::query()
            ->forDate(now()->subDay()->toDateString())
            ->whereNotNull('check_in')
            ->whereNull('check_out')
            ->count();

        $draftOrReviewPayroll = PayrollRun::whereIn('status', ['draft', 'review', 'approved'])->count();

        return [
            ['key' => 'pending_leave', 'label' => 'Pending leave approvals', 'count' => LeaveRequest::where('status', 'pending')->count(), 'link' => '/admin/hrm/requests?type=leave'],
            ['key' => 'attendance_corrections', 'label' => 'Attendance correction requests', 'count' => AttendanceCorrection::where('status', 'pending')->count(), 'link' => '/admin/hrm/requests?type=attendance_correction'],
            ['key' => 'missing_checkout', 'label' => 'Missing checkout (yesterday)', 'count' => $missingCheckoutCount, 'link' => '/admin/hrm/attendance?tab=daily&date='.now()->subDay()->toDateString()],
            ['key' => 'probation_ending', 'label' => 'Probation ending soon', 'count' => Employee::where('status', 'probation')->whereBetween('probation_end_date', [$today, now()->addDays($probationDays)->toDateString()])->count(), 'link' => '/admin/hrm/employees?status=probation'],
            ['key' => 'contract_ending', 'label' => 'Contract ending soon', 'count' => Employee::whereNotNull('contract_end_date')->whereBetween('contract_end_date', [$today, now()->addDays($contractDays)->toDateString()])->count(), 'link' => '/admin/hrm/employees'],
            ['key' => 'document_expiry', 'label' => 'Documents expiring soon', 'count' => EmployeeDocument::whereNotNull('expiry_date')->whereBetween('expiry_date', [$today, now()->addDays($documentDays)->toDateString()])->count(), 'link' => '/admin/hrm/employees'],
            ['key' => 'payroll_pending', 'label' => 'Payroll approval pending', 'count' => $draftOrReviewPayroll, 'link' => '/admin/hrm/payroll'],
            ['key' => 'salary_advance_pending', 'label' => 'Salary advance requests pending', 'count' => SalaryAdvance::where('status', 'pending')->count(), 'link' => '/admin/hrm/payroll?tab=adjustments'],
        ];
    }

    private function settings(): array
    {
        $module = InstalledPackage::query()->where('slug', 'hrm')->first();
        $defaultsPath = base_path('Modules/HRM/Config/settings.php');
        $defaults = is_file($defaultsPath) ? require $defaultsPath : [];

        return array_replace_recursive($defaults, is_array($module?->settings) ? $module->settings : []);
    }
}
