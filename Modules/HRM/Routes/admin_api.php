<?php

use Illuminate\Support\Facades\Route;
use Modules\HRM\Http\Controllers\Admin\AttendanceController;
use Modules\HRM\Http\Controllers\Admin\AttendanceCorrectionController;
use Modules\HRM\Http\Controllers\Admin\BranchController;
use Modules\HRM\Http\Controllers\Admin\DepartmentController;
use Modules\HRM\Http\Controllers\Admin\DesignationController;
use Modules\HRM\Http\Controllers\Admin\EmployeeController;
use Modules\HRM\Http\Controllers\Admin\EmployeeDocumentController;
use Modules\HRM\Http\Controllers\Admin\EmployeeQualificationController;
use Modules\HRM\Http\Controllers\Admin\EmploymentTypeController;
use Modules\HRM\Http\Controllers\Admin\HolidayController;
use Modules\HRM\Http\Controllers\Admin\HRMDashboardController;
use Modules\HRM\Http\Controllers\Admin\HRMSettingController;
use Modules\HRM\Http\Controllers\Admin\LeaveBalanceController;
use Modules\HRM\Http\Controllers\Admin\LeaveRequestController;
use Modules\HRM\Http\Controllers\Admin\LeaveTypeController;
use Modules\HRM\Http\Controllers\Admin\PayrollController;
use Modules\HRM\Http\Controllers\Admin\ReportController;
use Modules\HRM\Http\Controllers\Admin\RequestController;
use Modules\HRM\Http\Controllers\Admin\SalaryAdvanceController;
use Modules\HRM\Http\Controllers\Admin\SalaryGradeController;
use Modules\HRM\Http\Controllers\Admin\ShiftController;

Route::prefix('hrm')
    ->group(function (): void {
        Route::middleware('role.permission:hrm-dashboard')->group(function (): void {
            Route::get('/overview', HRMDashboardController::class);
        });

        Route::middleware('role.permission:hrm-employees')->group(function (): void {
            Route::get('employees-export', [EmployeeController::class, 'export'])->name('hrm.employees.export');
            Route::get('employees-import-template', [EmployeeController::class, 'importTemplate'])->name('hrm.employees.import-template');
            Route::get('employees-import-meta', [EmployeeController::class, 'importMeta']);
            Route::post('employees-import', [EmployeeController::class, 'import'])->middleware('role.permission:hrm-employees-create')->name('hrm.employees.import');
            Route::get('employees', [EmployeeController::class, 'index']);
            Route::get('employees/{employee}', [EmployeeController::class, 'show']);
            Route::post('employees', [EmployeeController::class, 'store'])->middleware('role.permission:hrm-employees-create');
            Route::post('employees/{employee}', [EmployeeController::class, 'update'])->middleware('role.permission:hrm-employees-edit');
            Route::delete('employees/{employee}', [EmployeeController::class, 'destroy'])->middleware('role.permission:hrm-employees-delete');
            Route::post('employees/{employee}/transfer', [EmployeeController::class, 'transfer'])->middleware('role.permission:hrm-employees-transfer');
            Route::post('employees/{employee}/resign', [EmployeeController::class, 'resign'])->middleware('role.permission:hrm-employees-resign');
            Route::post('employees/{employee}/terminate', [EmployeeController::class, 'terminate'])->middleware('role.permission:hrm-employees-resign');
            Route::post('employees/{employee}/reactivate', [EmployeeController::class, 'reactivate'])->middleware('role.permission:hrm-employees-edit');

            Route::post('employees/{employee}/documents', [EmployeeDocumentController::class, 'store'])->middleware('role.permission:hrm-employees-edit');
            Route::delete('employees/{employee}/documents/{document}', [EmployeeDocumentController::class, 'destroy'])->middleware('role.permission:hrm-employees-edit');

            Route::post('employees/{employee}/qualifications', [EmployeeQualificationController::class, 'store'])->middleware('role.permission:hrm-employees-edit');
            Route::put('employees/{employee}/qualifications/{qualification}', [EmployeeQualificationController::class, 'update'])->middleware('role.permission:hrm-employees-edit');
            Route::delete('employees/{employee}/qualifications/{qualification}', [EmployeeQualificationController::class, 'destroy'])->middleware('role.permission:hrm-employees-edit');
        });

        Route::middleware('role.permission:hrm-attendance')->group(function (): void {
            Route::get('attendance/daily', [AttendanceController::class, 'daily']);
            Route::get('attendance/monthly', [AttendanceController::class, 'monthly']);
            Route::get('attendance/monthly-export', [AttendanceController::class, 'exportMonthly']);
            Route::post('attendance/check-in', [AttendanceController::class, 'checkIn'])->middleware('role.permission:hrm-attendance-approve');
            Route::post('attendance/check-out', [AttendanceController::class, 'checkOut'])->middleware('role.permission:hrm-attendance-approve');
            Route::post('attendance/manual', [AttendanceController::class, 'markManual'])->middleware('role.permission:hrm-attendance-approve');
            Route::post('attendance/bulk-mark', [AttendanceController::class, 'bulkMark'])->middleware('role.permission:hrm-attendance-approve');

            Route::get('attendance-corrections', [AttendanceCorrectionController::class, 'index']);
            Route::post('employees/{employee}/attendance-corrections', [AttendanceCorrectionController::class, 'store']);
            Route::post('attendance-corrections/{correction}/approve', [AttendanceCorrectionController::class, 'approve'])->middleware('role.permission:hrm-attendance-approve');
            Route::post('attendance-corrections/{correction}/reject', [AttendanceCorrectionController::class, 'reject'])->middleware('role.permission:hrm-attendance-approve');

            Route::post('shifts/unassign', [ShiftController::class, 'unassign'])->middleware('role.permission:hrm-attendance-approve');
            Route::post('shifts/{shift}/assign', [ShiftController::class, 'assign'])->middleware('role.permission:hrm-attendance-approve');
        });

        Route::middleware('role.permission:hrm-leave')->group(function (): void {
            Route::get('leave-requests', [LeaveRequestController::class, 'index']);
            Route::get('leave-requests/calendar', [LeaveRequestController::class, 'calendar']);
            Route::post('employees/{employee}/leave-requests', [LeaveRequestController::class, 'store']);
            Route::get('leave-balances', [LeaveBalanceController::class, 'index']);
            Route::post('leave-balances/adjust', [LeaveBalanceController::class, 'adjust'])->middleware('role.permission:hrm-leave-approve');
        });

        Route::middleware('role.permission:hrm-leave,hrm-requests')->group(function (): void {
            Route::post('leave-requests/{leaveRequest}/approve', [LeaveRequestController::class, 'approve']);
            Route::post('leave-requests/{leaveRequest}/reject', [LeaveRequestController::class, 'reject']);
            Route::post('leave-requests/{leaveRequest}/cancel', [LeaveRequestController::class, 'cancel']);
        });

        Route::middleware('role.permission:hrm-holidays')->group(function (): void {
            Route::get('holidays', [HolidayController::class, 'index']);
            Route::post('holidays', [HolidayController::class, 'store'])->middleware('role.permission:hrm-leave-approve,hrm-holidays-manage');
            Route::put('holidays/{holiday}', [HolidayController::class, 'update'])->middleware('role.permission:hrm-leave-approve,hrm-holidays-manage');
            Route::delete('holidays/{holiday}', [HolidayController::class, 'destroy'])->middleware('role.permission:hrm-leave-approve,hrm-holidays-manage');
        });

        Route::middleware('role.permission:hrm-payroll')->group(function (): void {
            Route::get('payroll-runs', [PayrollController::class, 'index']);
            Route::get('payroll-runs/active-frequencies', [PayrollController::class, 'activeFrequencies']);
            Route::get('payroll-runs/preview', [PayrollController::class, 'preview']);
            Route::get('payroll-runs/{payrollRun}', [PayrollController::class, 'show']);
            Route::get('payroll-runs/{payrollRun}/payslips', [PayrollController::class, 'payslips']);
            Route::get('payroll-runs/{payrollRun}/salary-sheet-preview', [PayrollController::class, 'salarySheetPreview']);
            Route::get('payroll-runs/{payrollRun}/salary-sheet', [PayrollController::class, 'salarySheet']);
            Route::get('payroll-items/ytd-summary', [PayrollController::class, 'ytdSummary']);
            // "hrm-payroll-manage" alone can still do every action below (unchanged
            // behavior for existing roles); the granular prepare/approve/pay
            // permissions let larger companies split payroll into separate duties
            // (whoever prepares payroll isn't necessarily who approves or pays it).
            Route::post('payroll-runs/generate', [PayrollController::class, 'generate'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-prepare');
            Route::put('payroll-items/{item}', [PayrollController::class, 'updateItem'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-prepare');
            Route::post('payroll-runs/{payrollRun}/review', [PayrollController::class, 'review'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-prepare');
            Route::delete('payroll-runs/{payrollRun}', [PayrollController::class, 'destroy'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-prepare');
            Route::post('payroll-runs/{payrollRun}/approve', [PayrollController::class, 'approve'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-approve');
            Route::post('payroll-runs/{payrollRun}/reject', [PayrollController::class, 'reject'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-approve');
            Route::post('payroll-runs/{payrollRun}/mark-paid', [PayrollController::class, 'markPaid'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-pay');

            Route::get('salary-advances', [SalaryAdvanceController::class, 'index']);
            Route::post('employees/{employee}/salary-advances', [SalaryAdvanceController::class, 'store']);
            Route::post('salary-advances/{salaryAdvance}/approve', [SalaryAdvanceController::class, 'approve'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-approve');
            Route::post('salary-advances/{salaryAdvance}/reject', [SalaryAdvanceController::class, 'reject'])->middleware('role.permission:hrm-payroll-manage,hrm-payroll-approve');
        });

        Route::middleware('role.permission:hrm-requests')->group(function (): void {
            Route::get('requests', [RequestController::class, 'index']);
            Route::get('requests/pending-count', [RequestController::class, 'pendingCount']);
            Route::post('requests/{type}/{id}/approve', [RequestController::class, 'approve'])->middleware('role.permission:hrm-requests-approve');
            Route::post('requests/{type}/{id}/reject', [RequestController::class, 'reject'])->middleware('role.permission:hrm-requests-approve');
        });

        Route::middleware('role.permission:hrm-reports')->group(function (): void {
            Route::get('reports/types', [ReportController::class, 'types']);
            Route::get('reports/run', [ReportController::class, 'run']);
            Route::get('reports/employees', [ReportController::class, 'employees']);
            Route::get('reports/print-data', [ReportController::class, 'printData']);
            Route::get('reports/export', [ReportController::class, 'export']);
            Route::get('reports/export-pdf', [ReportController::class, 'exportPdf']);
        });

        // Master data lookups are readable by anyone with basic HRM access (needed
        // for Employee form dropdowns); mutations are restricted to hrm-settings.
        Route::middleware('role.permission:hrm-dashboard,hrm-employees,hrm-settings,hrm-attendance,hrm-leave,hrm-holidays,hrm-payroll,hrm-requests,hrm-reports')->group(function (): void {
            Route::get('branches', [BranchController::class, 'index']);
            Route::get('departments', [DepartmentController::class, 'index']);
            Route::get('designations', [DesignationController::class, 'index']);
            Route::get('employment-types', [EmploymentTypeController::class, 'index']);
            Route::get('salary-grades', [SalaryGradeController::class, 'index']);
            Route::get('shifts', [ShiftController::class, 'index']);
            Route::get('leave-types', [LeaveTypeController::class, 'index']);
        });

        Route::middleware('role.permission:hrm-settings')->group(function (): void {
            Route::get('settings', [HRMSettingController::class, 'show']);
            Route::put('settings', [HRMSettingController::class, 'update'])->middleware('role.permission:hrm-settings-edit');

            Route::post('branches', [BranchController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('branches/{branch}', [BranchController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('branches/{branch}', [BranchController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');

            Route::post('departments', [DepartmentController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('departments/{department}', [DepartmentController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('departments/{department}', [DepartmentController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');

            Route::post('designations', [DesignationController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('designations/{designation}', [DesignationController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('designations/{designation}', [DesignationController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');

            Route::post('employment-types', [EmploymentTypeController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('employment-types/{employmentType}', [EmploymentTypeController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('employment-types/{employmentType}', [EmploymentTypeController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');

            Route::post('salary-grades', [SalaryGradeController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('salary-grades/{salaryGrade}', [SalaryGradeController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('salary-grades/{salaryGrade}', [SalaryGradeController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');

            Route::post('shifts', [ShiftController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('shifts/{shift}', [ShiftController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('shifts/{shift}', [ShiftController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');

            Route::post('leave-types', [LeaveTypeController::class, 'store'])->middleware('role.permission:hrm-settings-edit');
            Route::put('leave-types/{leaveType}', [LeaveTypeController::class, 'update'])->middleware('role.permission:hrm-settings-edit');
            Route::delete('leave-types/{leaveType}', [LeaveTypeController::class, 'destroy'])->middleware('role.permission:hrm-settings-edit');
        });
    });
