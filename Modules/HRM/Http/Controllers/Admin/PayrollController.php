<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreExpensePaymentRequest;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Http\Requests\PayrollPeriodRequest;
use Modules\HRM\Http\Requests\PayrollSheetRequest;
use Modules\HRM\Http\Requests\UpdatePayrollItemRequest;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\PayrollItem;
use Modules\HRM\Models\PayrollRun;
use Modules\HRM\Services\PayrollCalculationService;
use Modules\HRM\Services\PayrollSheetPdfService;
use RuntimeException;

class PayrollController extends Controller
{
    public function __construct(
        private readonly PayrollCalculationService $payroll,
        private readonly PayrollSheetPdfService $payrollSheet,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $runs = PayrollRun::query()
            ->withCount('items')
            ->when($request->input('status'), fn ($q, $status) => $q->where('status', $status))
            ->when($request->input('frequency'), fn ($q, $frequency) => $q->where('frequency', $frequency))
            ->when($request->input('month'), fn ($q, $month) => $q->where('month', $month))
            ->when($request->input('year'), fn ($q, $year) => $q->where('year', $year))
            ->when($request->input('period_start'), fn ($q, $v) => $q->whereDate('period_start', $v))
            ->when($request->input('employee_id'), fn ($q, $employeeId) => $q->whereHas('items', fn ($q) => $q->where('employee_id', $employeeId)))
            ->orderByDesc('period_start')
            ->paginate((int) $request->input('per_page', 12));

        return response()->json($runs);
    }

    /**
     * Which pay frequencies actually have at least one active employee — lets
     * the Generate Payroll page skip showing a Pay Cycle picker at all when a
     * company only runs one cycle, instead of forcing a click through a
     * dropdown with a single meaningful option.
     */
    public function activeFrequencies(): JsonResponse
    {
        $frequencies = Employee::query()
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->distinct()
            ->pluck('payment_frequency')
            ->filter()
            ->values();

        return ApiResponse::success($frequencies);
    }

    public function preview(PayrollPeriodRequest $request): JsonResponse
    {
        return ApiResponse::success($this->payroll->previewRun(
            $request->frequency(),
            $request->periodStart(),
            $request->periodEnd()
        ));
    }

    public function generate(PayrollPeriodRequest $request): JsonResponse
    {
        try {
            $run = $this->payroll->generateRun(
                $request->frequency(),
                $request->periodStart(),
                $request->periodEnd(),
                $request->user()?->id
            );
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($run, 'Payroll run generated.');
    }

    public function show(Request $request, PayrollRun $payrollRun): JsonResponse
    {
        $relations = [
            'approvedBy:id,name', 'paidBy:id,name', 'createdBy:id,name', 'expense:id,expense_no,total_amount',
        ];

        if ($request->boolean('include_items', true)) {
            $employeeId = $request->input('employee_id');

            $relations['items'] = function ($query) use ($employeeId): void {
                $query->with([
                    'employee:id,name,employee_number,department_id,designation_id,photo,joining_date,salary_payment_method,salary_payment_details',
                    'employee.department:id,name',
                    'employee.designation:id,name',
                ]);

                if ($employeeId) {
                    $query->where('employee_id', $employeeId);
                }
            };
        }

        $payrollRun->load($relations);

        return ApiResponse::success($payrollRun);
    }

    /**
     * Paginated, lightweight per-employee rows for one run — used by the
     * Payslips list so opening a run with hundreds of employees doesn't load
     * (and render) every payslip's full earnings/deductions breakdown at
     * once. Opening one specific payslip still goes through show() with
     * ?employee_id=, which loads that employee's full detail only.
     */
    public function payslips(Request $request, PayrollRun $payrollRun): JsonResponse
    {
        $perPage = min(100, max(1, (int) $request->input('per_page', 15)));

        $items = $payrollRun->items()
            ->with('employee:id,name,employee_number,photo')
            ->when($request->input('employee_id'), fn ($query, $employeeId) => $query->where('employee_id', $employeeId))
            ->orderBy('id')
            ->paginate($perPage);

        return response()->json($items);
    }

    /**
     * Cumulative Gross/Deductions/Net for one employee across every finalized
     * (approved or paid) payroll run in the same calendar year, through and
     * including the given run's period — the "Year to Date" figures a real
     * payslip shows next to the current period's figures.
     */
    public function ytdSummary(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:hrm_employees,id'],
            'through_run_id' => ['required', 'integer', 'exists:hrm_payroll_runs,id'],
        ]);

        $throughRun = PayrollRun::findOrFail($data['through_run_id']);

        $totals = PayrollItem::query()
            ->where('employee_id', $data['employee_id'])
            ->whereHas('run', fn ($query) => $query
                ->whereIn('status', ['approved', 'paid'])
                ->whereYear('period_start', $throughRun->period_start->year)
                ->where('period_end', '<=', $throughRun->period_end))
            ->selectRaw('COALESCE(SUM(gross_salary), 0) as gross, COALESCE(SUM(net_salary), 0) as net, COALESCE(SUM(attendance_deduction + unpaid_leave_deduction + late_deduction + advance_deduction + other_deduction), 0) as deductions, COUNT(*) as run_count')
            ->first();

        return ApiResponse::success([
            'year' => $throughRun->period_start->year,
            'run_count' => (int) $totals->run_count,
            'gross' => (float) $totals->gross,
            'deductions' => (float) $totals->deductions,
            'net' => (float) $totals->net,
        ]);
    }

    public function salarySheet(PayrollSheetRequest $request, PayrollRun $payrollRun)
    {
        return $this->payrollSheet
            ->build($payrollRun, $request->validated('columns'))
            ->download($this->payrollSheet->filename($payrollRun));
    }

    public function salarySheetPreview(PayrollSheetRequest $request, PayrollRun $payrollRun): JsonResponse
    {
        return ApiResponse::success($this->payrollSheet->preview(
            $payrollRun,
            $request->validated('columns'),
            (int) $request->validated('page', 1),
            (int) $request->validated('per_page', 10),
        ));
    }

    public function updateItem(UpdatePayrollItemRequest $request, PayrollItem $item): JsonResponse
    {
        try {
            $item = $this->payroll->updateItem($item, $request->validated());
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($item, 'Payroll item updated.');
    }

    public function review(PayrollRun $payrollRun): JsonResponse
    {
        try {
            $run = $this->payroll->moveToReview($payrollRun);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($run, 'Payroll submitted for approval.');
    }

    public function approve(Request $request, PayrollRun $payrollRun): JsonResponse
    {
        try {
            $run = $this->payroll->approve($payrollRun, $request->user()?->id);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($run, 'Payroll run approved.');
    }

    public function reject(Request $request, PayrollRun $payrollRun): JsonResponse
    {
        $data = $request->validate(['comment' => ['nullable', 'string', 'max:1000']]);

        try {
            $run = $this->payroll->reject($payrollRun, $request->user()?->id, $data['comment'] ?? null);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($run, 'Payroll sent back to draft for correction.');
    }

    public function destroy(PayrollRun $payrollRun): JsonResponse
    {
        try {
            $this->payroll->deleteDraft($payrollRun);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success(null, 'Payroll draft deleted.');
    }

    public function markPaid(StoreExpensePaymentRequest $request, PayrollRun $payrollRun): JsonResponse
    {
        try {
            $run = $this->payroll->markPaid($payrollRun, $request->user()?->id, $request->validated(), $request->file('attachment'));
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($run->load('expense:id,expense_no,total_amount'), 'Payroll run marked as paid.');
    }
}
