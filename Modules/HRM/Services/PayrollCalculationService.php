<?php

namespace Modules\HRM\Services;

use App\Models\ExpenseCategory;
use App\Models\InstalledPackage;
use App\Services\Expense\ExpenseManager;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\HRM\Models\Attendance;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\LeaveRequest;
use Modules\HRM\Models\PayrollItem;
use Modules\HRM\Models\PayrollRun;
use Modules\HRM\Models\SalaryAdvance;
use RuntimeException;

class PayrollCalculationService
{
    public function __construct(
        private readonly ExpenseManager $expenses,
        private readonly HRMNotificationService $hrmNotifications,
        private readonly LeaveService $leaves,
    ) {}

    public function previewRun(string $frequency, Carbon $start, Carbon $end): array
    {
        $existingRun = PayrollRun::query()
            ->where('frequency', $frequency)
            ->whereDate('period_start', $start->toDateString())
            ->whereDate('period_end', $end->toDateString())
            ->first();

        $overlappingRun = PayrollRun::query()
            ->where('frequency', $frequency)
            ->whereDate('period_start', '<=', $end->toDateString())
            ->whereDate('period_end', '>=', $start->toDateString())
            ->when($existingRun, fn ($query) => $query->where('id', '!=', $existingRun->id))
            ->orderBy('period_start')
            ->first();

        $employees = $this->eligibleEmployees($frequency, $start, $end, false);
        $employeeIds = $employees->pluck('id');
        $availableAdvances = SalaryAdvance::query()
            ->whereIn('employee_id', $employeeIds)
            ->where('status', 'approved')
            ->whereNull('payroll_item_id');

        $warnings = [];

        if ($end->isAfter(today())) {
            $warnings[] = 'This pay period has not ended yet. Attendance and leave changes made later will require regenerating the draft.';
        }

        $zeroSalaryCount = $employees->filter(fn (Employee $employee) => (float) $employee->basic_salary <= 0)->count();
        if ($zeroSalaryCount > 0) {
            $warnings[] = "{$zeroSalaryCount} employee(s) have zero basic salary. Review their salary setup before approval.";
        }

        $missingPaymentMethodCount = $employees->filter(fn (Employee $employee) => empty($employee->salary_payment_method))->count();
        if ($missingPaymentMethodCount > 0) {
            $warnings[] = "{$missingPaymentMethodCount} employee(s) have no salary payment method configured.";
        }

        return [
            'frequency' => $frequency,
            'period_start' => $start->toDateString(),
            'period_end' => $end->toDateString(),
            'employee_count' => $employees->count(),
            'zero_salary_count' => $zeroSalaryCount,
            'missing_payment_method_count' => $missingPaymentMethodCount,
            'approved_advance_count' => (clone $availableAdvances)->count(),
            'approved_advance_amount' => round((float) $availableAdvances->sum('amount'), 2),
            'existing_run' => $existingRun ? [
                'id' => $existingRun->id,
                'status' => $existingRun->status,
            ] : null,
            'overlapping_run' => $overlappingRun ? [
                'id' => $overlappingRun->id,
                'status' => $overlappingRun->status,
                'period_start' => $overlappingRun->period_start?->toDateString(),
                'period_end' => $overlappingRun->period_end?->toDateString(),
            ] : null,
            'warnings' => $warnings,
            'can_generate' => ! $overlappingRun
                && $employees->isNotEmpty()
                && (! $existingRun || $existingRun->status === 'draft'),
        ];
    }

    /**
     * Generates (or resumes) a payroll run for one pay period. Only employees
     * whose own `payment_frequency` matches `$frequency` are pulled in — a
     * company can run weekly payroll for hourly staff and monthly payroll for
     * salaried staff side by side without either double-paying or skipping
     * anyone, since each employee belongs to exactly one frequency.
     *
     * @throws RuntimeException
     */
    public function generateRun(string $frequency, Carbon $start, Carbon $end, ?int $createdBy): PayrollRun
    {
        return DB::transaction(function () use ($frequency, $start, $end, $createdBy): PayrollRun {
            $run = PayrollRun::where('frequency', $frequency)
                ->whereDate('period_start', $start->toDateString())
                ->whereDate('period_end', $end->toDateString())
                ->lockForUpdate()
                ->first();

            $overlappingRun = PayrollRun::query()
                ->where('frequency', $frequency)
                ->whereDate('period_start', '<=', $end->toDateString())
                ->whereDate('period_end', '>=', $start->toDateString())
                ->when($run, fn ($query) => $query->where('id', '!=', $run->id))
                ->lockForUpdate()
                ->first();

            if ($overlappingRun) {
                throw new RuntimeException(
                    "This period overlaps payroll run #{$overlappingRun->id} ({$overlappingRun->period_start->format('M j')} - {$overlappingRun->period_end->format('M j, Y')})."
                );
            }

            $employees = $this->eligibleEmployees($frequency, $start, $end);

            if (! $run && $employees->isEmpty()) {
                throw new RuntimeException('No eligible employees were found for this payroll frequency and period.');
            }

            if (! $run) {
                $run = PayrollRun::create([
                    'frequency' => $frequency,
                    'period_start' => $start->toDateString(),
                    'period_end' => $end->toDateString(),
                    'month' => $start->month,
                    'year' => $start->year,
                    'status' => 'draft',
                    'created_by' => $createdBy,
                ]);
            }

            if ($run->status !== 'draft') {
                throw new RuntimeException('This payroll run has already moved past draft and cannot be regenerated.');
            }

            $eligibleEmployeeIds = $employees->pluck('id');
            $staleItems = $eligibleEmployeeIds->isEmpty()
                ? $run->items()->get()
                : $run->items()->whereNotIn('employee_id', $eligibleEmployeeIds)->get();

            foreach ($staleItems as $staleItem) {
                $staleItem->delete();
            }

            foreach ($employees as $employee) {
                $existing = PayrollItem::where('run_id', $run->id)->where('employee_id', $employee->id)->first();
                $advances = SalaryAdvance::query()
                    ->where('employee_id', $employee->id)
                    ->where('status', 'approved')
                    ->where(function ($query) use ($existing): void {
                        $query->whereNull('payroll_item_id');
                        if ($existing) {
                            $query->orWhere('payroll_item_id', $existing->id);
                        }
                    })
                    ->lockForUpdate()
                    ->get();

                $computed = $this->calculateItem($employee, $start, $end, $existing, $advances);

                $item = PayrollItem::updateOrCreate(
                    ['run_id' => $run->id, 'employee_id' => $employee->id],
                    $computed
                );

                if ($advances->isNotEmpty()) {
                    SalaryAdvance::query()
                        ->whereIn('id', $advances->pluck('id'))
                        ->update(['payroll_item_id' => $item->id]);
                }
            }

            $this->recalculateTotals($run);

            return $run->refresh()->load('items.employee');
        });
    }

    /**
     * Automation entry point (run daily by `hrm:auto-generate-payroll`, gated
     * behind the "Auto-generate payroll drafts" setting). For each pay
     * frequency that has at least one prior run, chains the next period
     * directly off where the last one ended and generates its draft once
     * that period has fully elapsed — so a non-technical admin never has to
     * remember to click Generate, they only need to review/approve/pay the
     * draft that is already waiting. Never auto-approves or auto-pays —
     * every step that moves money still needs a human click. A frequency
     * with no run yet is left alone: the first run of each frequency has to
     * be created manually once, which anchors the cadence going forward.
     *
     * @return array<int, array{frequency: string, run_id: ?int, period_start: string, period_end: string, error: ?string}>
     */
    public function autoGenerateDueRuns(?int $maxPeriodsPerFrequency = 6): array
    {
        $results = [];

        foreach (['monthly', 'weekly', 'biweekly'] as $frequency) {
            $lastRun = PayrollRun::where('frequency', $frequency)->orderByDesc('period_end')->first();

            if (! $lastRun) {
                continue;
            }

            $cursor = $lastRun->period_end->copy()->addDay();
            $iterations = 0;

            while ($iterations < $maxPeriodsPerFrequency) {
                $start = $cursor->copy();
                $end = $frequency === 'monthly'
                    ? $start->copy()->endOfMonth()
                    : $start->copy()->addDays($frequency === 'weekly' ? 6 : 13);

                if ($end->isAfter(today()->subDay())) {
                    break;
                }

                try {
                    $run = $this->generateRun($frequency, $start, $end, null);
                    $results[] = ['frequency' => $frequency, 'run_id' => $run->id, 'period_start' => $start->toDateString(), 'period_end' => $end->toDateString(), 'error' => null];
                } catch (RuntimeException $exception) {
                    $results[] = ['frequency' => $frequency, 'run_id' => null, 'period_start' => $start->toDateString(), 'period_end' => $end->toDateString(), 'error' => $exception->getMessage()];
                }

                $cursor = $end->copy()->addDay();
                $iterations++;
            }
        }

        return $results;
    }

    public function calculateItem(Employee $employee, Carbon $start, Carbon $end, ?PayrollItem $existing = null, ?Collection $advances = null): array
    {
        $settings = $this->settings();
        // `basic_salary` is the full amount for one pay period at this
        // employee's frequency. New joiners and employees leaving mid-period
        // are paid only for the calendar portion in which they were employed.
        $daysInPeriod = $start->diffInDays($end) + 1;
        $periodBasic = (float) $employee->basic_salary;
        $employmentStart = $employee->joining_date?->greaterThan($start) ? $employee->joining_date->copy() : $start->copy();
        $employmentEnd = $employee->resigned_at && $employee->resigned_at->lt($end) ? $employee->resigned_at->copy() : $end->copy();
        $payableDays = $employmentEnd->gte($employmentStart) ? $employmentStart->diffInDays($employmentEnd) + 1 : 0;
        $prorationFactor = $daysInPeriod > 0 ? min(1, $payableDays / $daysInPeriod) : 0;
        $basic = round($periodBasic * $prorationFactor, 2);
        $perDayRate = $daysInPeriod > 0 ? $periodBasic / $daysInPeriod : 0;
        $hourlyRate = $perDayRate / 8;

        $allowances = collect($employee->allowances ?? [])->sum(fn ($row) => match ($row['type'] ?? 'fixed') {
            'percentage' => $basic * ((float) ($row['amount'] ?? 0) / 100),
            default => (float) ($row['amount'] ?? 0) * $prorationFactor,
        });

        $attendance = Attendance::where('employee_id', $employee->id)->between($start->toDateString(), $end->toDateString())->get();
        $absentDays = $attendance->where('status', 'absent')->count();
        $halfDays = $attendance
            ->where('status', 'half_day')
            ->filter(fn (Attendance $row) => $row->leave_request_id === null && $row->source !== 'leave')
            ->count();
        $totalLateMinutes = $attendance->sum('late_minutes');
        $totalOvertimeMinutes = $attendance->sum('overtime_minutes');

        $unpaidLeaveDays = LeaveRequest::where('employee_id', $employee->id)
            ->where('status', 'approved')
            ->overlapping($start->toDateString(), $end->toDateString())
            ->whereHas('leaveType', fn ($q) => $q->where('is_paid', false))
            ->get()
            ->sum(function (LeaveRequest $leave) use ($employee, $start, $end) {
                $overlapStart = $leave->start_date->max($start);
                $overlapEnd = $leave->end_date->min($end);

                return $this->leaves->calculateDays(
                    $employee,
                    $overlapStart->toDateString(),
                    $overlapEnd->toDateString(),
                    $leave->half_day && $leave->start_date->isSameDay($leave->end_date),
                );
            });

        $deductibleHalfDays = ($settings['payroll']['deduct_half_days'] ?? true) ? ($halfDays * 0.5) : 0;
        $attendanceDeduction = round(($absentDays + $deductibleHalfDays) * $perDayRate, 2);
        $unpaidLeaveDeduction = round($unpaidLeaveDays * $perDayRate, 2);
        $lateDeduction = round(($totalLateMinutes / 60) * $hourlyRate * 0.5, 2);
        $overtimePay = round(($totalOvertimeMinutes / 60) * $hourlyRate * (float) ($settings['payroll']['overtime_rate_multiplier'] ?? 1.5), 2);

        $pendingAdvances = $advances ?? SalaryAdvance::query()
            ->where('employee_id', $employee->id)
            ->where('status', 'approved')
            ->whereNull('payroll_item_id')
            ->get();
        $advanceDeduction = round((float) $pendingAdvances->sum('amount'), 2);

        $bonus = $existing?->bonus ?? 0;
        $otherDeduction = $existing?->other_deduction ?? 0;

        $gross = round($basic + $allowances + $overtimePay + (float) $bonus, 2);
        $net = max(0, round($gross - $attendanceDeduction - $unpaidLeaveDeduction - $lateDeduction - $advanceDeduction - (float) $otherDeduction, 2));

        return [
            'basic_salary' => $basic,
            'allowances' => round($allowances, 2),
            'attendance_deduction' => $attendanceDeduction,
            'unpaid_leave_deduction' => $unpaidLeaveDeduction,
            'late_deduction' => $lateDeduction,
            'overtime_pay' => $overtimePay,
            'bonus' => $bonus,
            'advance_deduction' => $advanceDeduction,
            'other_deduction' => $otherDeduction,
            'gross_salary' => $gross,
            'net_salary' => $net,
        ];
    }

    public function updateItem(PayrollItem $item, array $data): PayrollItem
    {
        $item->loadMissing('run');
        $this->assertStatus($item->run, 'draft');

        $bonus = (float) ($data['bonus'] ?? $item->bonus);
        $otherDeduction = (float) ($data['other_deduction'] ?? $item->other_deduction);
        $gross = round((float) $item->basic_salary + (float) $item->allowances + (float) $item->overtime_pay + $bonus, 2);
        $net = max(0, round($gross - (float) $item->attendance_deduction - (float) $item->unpaid_leave_deduction - (float) $item->late_deduction - (float) $item->advance_deduction - $otherDeduction, 2));

        $item->update([
            'bonus' => $bonus,
            'other_deduction' => $otherDeduction,
            'gross_salary' => $gross,
            'net_salary' => $net,
            'notes' => $data['notes'] ?? $item->notes,
        ]);

        $this->recalculateTotals($item->run);

        return $item->refresh();
    }

    public function moveToReview(PayrollRun $run): PayrollRun
    {
        return DB::transaction(function () use ($run): PayrollRun {
            $lockedRun = PayrollRun::query()->whereKey($run->id)->lockForUpdate()->firstOrFail();
            $this->assertStatus($lockedRun, 'draft');

            if (! $lockedRun->items()->exists()) {
                throw new RuntimeException('This payroll run has no employees and cannot be submitted for approval.');
            }

            $lockedRun->update(['status' => 'review']);

            $this->notifyStatus($lockedRun, 'hrm-payroll-manage', 'Payroll pending approval', "{$this->periodLabel($lockedRun)} payroll is ready for approval.");

            return $lockedRun->refresh();
        });
    }

    public function approve(PayrollRun $run, ?int $approverId): PayrollRun
    {
        return DB::transaction(function () use ($run, $approverId): PayrollRun {
            $lockedRun = PayrollRun::query()->whereKey($run->id)->lockForUpdate()->firstOrFail();
            $this->assertStatus($lockedRun, 'review');
            $lockedRun->update(['status' => 'approved', 'approved_by' => $approverId, 'approved_at' => now(), 'review_comment' => null]);

            $this->notifyStatus($lockedRun, 'hrm-payroll-manage', 'Payroll run approved', "{$this->periodLabel($lockedRun)} payroll was approved and is ready to be marked paid.");

            return $lockedRun->refresh();
        });
    }

    /**
     * Sends a submitted payroll back to draft so an admin can adjust it —
     * mirrors LeaveRequest's approve/reject shape so approvers always have a
     * way out besides Approve.
     *
     * @throws RuntimeException
     */
    public function reject(PayrollRun $run, ?int $actorId, ?string $comment): PayrollRun
    {
        return DB::transaction(function () use ($run, $comment): PayrollRun {
            $lockedRun = PayrollRun::query()->whereKey($run->id)->lockForUpdate()->firstOrFail();
            $this->assertStatus($lockedRun, 'review');
            $lockedRun->update(['status' => 'draft', 'review_comment' => $comment]);

            $message = "{$this->periodLabel($lockedRun)} payroll was sent back to draft for correction.";
            if ($comment) {
                $message .= " Reason: {$comment}";
            }
            $this->notifyStatus($lockedRun, 'hrm-payroll-manage', 'Payroll sent back for correction', $message);

            return $lockedRun->refresh();
        });
    }

    /**
     * Deletes a mistakenly-generated draft (wrong period, wrong frequency,
     * etc.) — only drafts, since anything past draft has already been acted
     * on. Un-links any salary advances the draft had claimed so they remain
     * available for the run that actually should include them.
     *
     * @throws RuntimeException
     */
    public function deleteDraft(PayrollRun $run): void
    {
        DB::transaction(function () use ($run): void {
            $lockedRun = PayrollRun::query()->whereKey($run->id)->lockForUpdate()->firstOrFail();
            $this->assertStatus($lockedRun, 'draft');

            SalaryAdvance::whereIn('payroll_item_id', $lockedRun->items()->pluck('id'))
                ->update(['payroll_item_id' => null]);

            $lockedRun->delete();
        });
    }

    /**
     * @throws RuntimeException
     */
    public function markPaid(PayrollRun $run, ?int $paidById, array $paymentData = [], ?UploadedFile $attachment = null): PayrollRun
    {
        return DB::transaction(function () use ($run, $paidById, $paymentData, $attachment): PayrollRun {
            $lockedRun = PayrollRun::query()->whereKey($run->id)->lockForUpdate()->firstOrFail();
            $this->assertStatus($lockedRun, 'approved');
            $lockedRun->load('items.employee');

            $settings = $this->settings();

            $autoCreateExpense = $settings['payroll']['auto_create_expense'] ?? true;

            if ($autoCreateExpense) {
                $expense = $this->createExpense($lockedRun, $paidById, $paymentData, $attachment);
                $lockedRun->expense_id = $expense->id;
            }

            $lockedRun->status = 'paid';
            $lockedRun->paid_by = $paidById;
            $lockedRun->paid_at = now();
            $lockedRun->save();

            foreach ($lockedRun->items as $item) {
                SalaryAdvance::where('payroll_item_id', $item->id)
                    ->where('status', 'approved')
                    ->update(['status' => 'deducted']);
            }

            $message = "{$this->periodLabel($lockedRun)} payroll was marked paid.";
            if ($autoCreateExpense) {
                $message .= ' A matching expense was posted to Accounts.';
            }

            $this->notifyStatus($lockedRun, 'hrm-payroll-manage', 'Payroll run paid', $message);

            return $lockedRun->refresh();
        });
    }

    private function notifyStatus(PayrollRun $run, string $permissionKey, string $title, string $message): void
    {
        $this->hrmNotifications->notifyMany(
            $this->hrmNotifications->usersWithPermission($permissionKey),
            'hrm.payroll.'.$run->status,
            $title,
            $message,
            $run,
            ['route' => '/hrm/payroll'],
        );
    }

    private function periodLabel(PayrollRun $run): string
    {
        if ($run->frequency === 'monthly') {
            return Carbon::create($run->year, $run->month, 1)->format('F Y');
        }

        return $run->period_start->format('M j').' - '.$run->period_end->format('M j, Y');
    }

    private function createExpense(PayrollRun $run, ?int $actorId, array $paymentData = [], ?UploadedFile $attachment = null)
    {
        $category = ExpenseCategory::firstOrCreate(
            ['slug' => 'hrm-payroll'],
            ['name' => 'Payroll / Salaries', 'applicable_modules' => ['hrm'], 'requires_source' => false, 'is_quick' => false, 'is_other' => false, 'is_active' => true]
        );

        $periodLabel = $this->periodLabel($run);
        $payNow = $paymentData !== [];

        return $this->expenses->create([
            'module_key' => 'hrm',
            'paid_to' => "Payroll - {$periodLabel}",
            'reference_no' => "PAYROLL-{$run->id}",
            'expense_date' => now(business_timezone())->toDateString(),
            'items' => [[
                'category_id' => $category->id,
                'item_name' => $category->name,
                'description' => "Payroll for {$periodLabel} ({$run->items->count()} employee(s))",
                'quantity' => 1,
                'unit_price' => (float) $run->total_net,
            ]],
            'discount_type' => 'fixed', 'discount_value' => 0,
            'tax_type' => 'fixed', 'tax_value' => 0,
            'additional_charge' => 0, 'round_off' => 0,
            'action' => 'approve',
            'internal_note' => "Auto-created by HRM payroll run #{$run->id}.",
            'pay_now' => $payNow,
            'payment' => $payNow ? [
                // The amount always equals the run's own net payable — the payment
                // modal only collects *how*/*when* it was paid, not how much.
                'amount' => (float) $run->total_net,
                'date' => $paymentData['date'],
                'method' => $paymentData['method'],
                'method_info' => $paymentData['method_info'] ?? null,
                'reference_no' => $paymentData['reference_no'] ?? null,
                'note' => $paymentData['note'] ?? null,
                'meta' => $paymentData['meta'] ?? [],
            ] : null,
        ], [], $attachment, $actorId);
    }

    private function recalculateTotals(PayrollRun $run): void
    {
        $items = $run->items()->get();

        $run->update([
            'total_gross' => $items->sum('gross_salary'),
            'total_deductions' => $items->sum(fn (PayrollItem $item) => $item->attendance_deduction + $item->unpaid_leave_deduction + $item->late_deduction + $item->advance_deduction + $item->other_deduction),
            'total_net' => $items->sum('net_salary'),
        ]);
    }

    private function eligibleEmployees(string $frequency, Carbon $start, Carbon $end, bool $withShift = true): Collection
    {
        return Employee::query()
            ->when($withShift, fn ($query) => $query->with('shift'))
            ->where('payment_frequency', $frequency)
            ->where('joining_date', '<=', $end->toDateString())
            ->where(function ($query) use ($start): void {
                $query->whereNull('resigned_at')->orWhere('resigned_at', '>=', $start->toDateString());
            })
            ->whereIn('status', ['active', 'probation', 'on_notice', 'resigned', 'terminated'])
            ->get();
    }

    private function assertStatus(PayrollRun $run, string $expected): void
    {
        if ($run->status !== $expected) {
            throw new RuntimeException("This payroll run must be in '{$expected}' status for this action (currently '{$run->status}').");
        }
    }

    private function settings(): array
    {
        $module = InstalledPackage::query()->where('slug', 'hrm')->first();
        $defaultsPath = base_path('Modules/HRM/Config/settings.php');
        $defaults = is_file($defaultsPath) ? require $defaultsPath : [];

        return array_replace_recursive($defaults, is_array($module?->settings) ? $module->settings : []);
    }
}
