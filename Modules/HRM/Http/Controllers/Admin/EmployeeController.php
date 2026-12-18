<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\HRM\Http\Requests\ImportEmployeesRequest;
use Modules\HRM\Http\Requests\EmployeeImportTemplateRequest;
use Modules\HRM\Http\Requests\StoreEmployeeRequest;
use Modules\HRM\Http\Requests\TransferEmployeeRequest;
use Modules\HRM\Http\Requests\UpdateEmployeeRequest;
use Modules\HRM\Models\Employee;
use Modules\HRM\Services\EmployeeCsvService;
use Modules\HRM\Services\EmployeeService;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class EmployeeController extends Controller
{
    public function __construct(
        private readonly EmployeeService $employees,
        private readonly EmployeeCsvService $employeeCsv,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['search', 'department_id', 'designation_id', 'branch_id', 'employment_type_id', 'status', 'statuses', 'login_access', 'per_page']);
        $statuses = array_values(array_intersect(
            (array) ($filters['statuses'] ?? []),
            ['active', 'probation', 'on_notice', 'resigned', 'terminated', 'inactive'],
        ));
        $perPage = min(500, max(1, (int) ($filters['per_page'] ?? 10)));

        $employees = Employee::query()
            ->with(['department:id,name', 'designation:id,name', 'branch:id,name', 'employmentType:id,name', 'user:id,name,email,status'])
            ->search($filters['search'] ?? null)
            ->when($filters['department_id'] ?? null, fn ($q, $v) => $q->where('department_id', $v))
            ->when($filters['designation_id'] ?? null, fn ($q, $v) => $q->where('designation_id', $v))
            ->when($filters['branch_id'] ?? null, fn ($q, $v) => $q->where('branch_id', $v))
            ->when($filters['employment_type_id'] ?? null, fn ($q, $v) => $q->where('employment_type_id', $v))
            ->when($filters['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($statuses, fn ($q) => $q->whereIn('status', $statuses))
            ->when(($filters['login_access'] ?? null) === 'linked', fn ($q) => $q->whereNotNull('user_id'))
            ->when(($filters['login_access'] ?? null) === 'none', fn ($q) => $q->whereNull('user_id'))
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json($employees);
    }

    public function show(Employee $employee): JsonResponse
    {
        $employee->load([
            'department', 'designation', 'branch', 'employmentType', 'salaryGrade', 'shift',
            'reportingManager:id,name,employee_number', 'user:id,name,email,phone,status',
            'documents.uploadedBy:id,name', 'qualifications', 'transfers.fromDepartment:id,name',
            'transfers.toDepartment:id,name', 'transfers.fromDesignation:id,name', 'transfers.toDesignation:id,name',
            'transfers.createdBy:id,name', 'activityLogs.actor:id,name',
        ]);

        $viewer = request()->user();
        $canViewCompensation = $viewer?->isSuperAdmin()
            || $viewer?->hasPermission('hrm-payroll')
            || $viewer?->hasPermission('hrm-employees-edit');

        if (! $canViewCompensation) {
            $employee->makeHidden([
                'salary_grade_id',
                'salary_grade',
                'basic_salary',
                'allowances',
                'gross_salary',
                'payment_frequency',
                'salary_payment_method',
                'salary_payment_details',
            ]);
        }

        return ApiResponse::success($employee);
    }

    public function store(StoreEmployeeRequest $request): JsonResponse
    {
        $data = $request->validated();

        if ($request->hasFile('photo')) {
            $data['photo'] = $request->file('photo')->store('uploads/hrm/employees', 'public');
        }

        $warning = $this->employees->duplicateStaffWarning($data);

        $employee = $this->employees->create($data, $request->user()?->id);

        return ApiResponse::success([
            'employee' => $employee->load(['department', 'designation', 'branch', 'user:id,name,email']),
            'warning' => $warning,
        ], 'Employee created.', 201);
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): JsonResponse
    {
        $data = $request->validated();

        if ($request->boolean('remove_photo') && ! $request->hasFile('photo')) {
            if ($employee->photo) {
                Storage::disk('public')->delete($employee->photo);
            }
            $data['photo'] = null;
        }

        if ($request->hasFile('photo')) {
            if ($employee->photo) {
                Storage::disk('public')->delete($employee->photo);
            }
            $data['photo'] = $request->file('photo')->store('uploads/hrm/employees', 'public');
        }

        $warning = $this->employees->duplicateStaffWarning($data, $employee);

        $employee = $this->employees->update($employee, $data, $request->user()?->id);

        return ApiResponse::success([
            'employee' => $employee->load(['department', 'designation', 'branch', 'user:id,name,email']),
            'warning' => $warning,
        ], 'Employee updated.');
    }

    public function destroy(Employee $employee): JsonResponse
    {
        if ($employee->photo) {
            Storage::disk('public')->delete($employee->photo);
        }

        $employee->delete();

        return ApiResponse::success(null, 'Employee removed.');
    }

    public function transfer(TransferEmployeeRequest $request, Employee $employee): JsonResponse
    {
        $this->employees->transfer($employee, $request->validated(), $request->user()?->id);

        return ApiResponse::success($employee->refresh()->load(['department', 'designation', 'transfers']), 'Employee record updated.');
    }

    public function resign(Request $request, Employee $employee): JsonResponse
    {
        $data = $request->validate([
            'resigned_at' => 'nullable|date',
            'reason' => 'nullable|string|max:1000',
            'exit_note' => 'nullable|string|max:2000',
            'disable_login' => 'sometimes|boolean',
        ]);

        $employee = $this->employees->resign($employee, $data, $request->user()?->id);

        return ApiResponse::success($employee, 'Employee marked as resigned.');
    }

    public function terminate(Request $request, Employee $employee): JsonResponse
    {
        $data = $request->validate([
            'resigned_at' => 'nullable|date',
            'reason' => 'nullable|string|max:1000',
            'exit_note' => 'nullable|string|max:2000',
            'disable_login' => 'sometimes|boolean',
        ]);

        $employee = $this->employees->terminate($employee, $data, $request->user()?->id);

        return ApiResponse::success($employee, 'Employee marked as terminated.');
    }

    public function reactivate(Request $request, Employee $employee): JsonResponse
    {
        $employee = $this->employees->reactivate($employee, $request->user()?->id);

        return ApiResponse::success($employee, 'Employee reactivated.');
    }

    public function export(Request $request): StreamedResponse
    {
        $filters = $request->only([
            'search',
            'department_id',
            'designation_id',
            'branch_id',
            'employment_type_id',
            'status',
            'login_access',
        ]);

        return $this->employeeCsv->export($filters);
    }

    public function importMeta(): JsonResponse
    {
        return ApiResponse::success($this->employeeCsv->metadata());
    }

    public function importTemplate(EmployeeImportTemplateRequest $request): StreamedResponse|BinaryFileResponse
    {
        return $this->employeeCsv->template($request->validated('columns', []), $request->validated('format', 'csv'));
    }

    public function import(ImportEmployeesRequest $request): JsonResponse
    {
        $result = $this->employeeCsv->import(
            $request->file('file'),
            $request->string('duplicate_strategy')->toString(),
            $request->user()?->id,
            $request->boolean('preview'),
            $request->validated('mapping', []),
        );

        return ApiResponse::success($result, $request->boolean('preview') ? 'Review the employee import.' : 'Employee import completed.');
    }
}
