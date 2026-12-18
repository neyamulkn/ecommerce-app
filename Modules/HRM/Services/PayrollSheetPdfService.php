<?php

namespace Modules\HRM\Services;

use App\Models\Currency;
use App\Models\PaymentMethod;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Modules\HRM\Models\PayrollItem;
use Modules\HRM\Models\PayrollRun;
use Spatie\LaravelPdf\Facades\Pdf;
use Spatie\LaravelPdf\PdfBuilder;

class PayrollSheetPdfService
{
    public const COLUMNS = [
        'serial' => ['label' => 'SL', 'type' => 'text'],
        'employee_id' => ['label' => 'Employee ID', 'type' => 'text'],
        'employee_name' => ['label' => 'Employee Name', 'type' => 'text'],
        'department' => ['label' => 'Department', 'type' => 'text'],
        'designation' => ['label' => 'Designation', 'type' => 'text'],
        'work_location' => ['label' => 'Work Location', 'type' => 'text'],
        'payment_method' => ['label' => 'Payment Method', 'type' => 'text'],
        'payment_details' => ['label' => 'Payment Details', 'type' => 'text'],
        'basic_salary' => ['label' => 'Basic Salary', 'type' => 'money'],
        'allowances' => ['label' => 'Allowances', 'type' => 'money'],
        'overtime_pay' => ['label' => 'Overtime', 'type' => 'money'],
        'bonus' => ['label' => 'Bonus', 'type' => 'money'],
        'gross_salary' => ['label' => 'Gross Salary', 'type' => 'money'],
        'attendance_deduction' => ['label' => 'Attendance Deduction', 'type' => 'money'],
        'unpaid_leave_deduction' => ['label' => 'Unpaid Leave', 'type' => 'money'],
        'late_deduction' => ['label' => 'Late Deduction', 'type' => 'money'],
        'advance_deduction' => ['label' => 'Salary Advance', 'type' => 'money'],
        'other_deduction' => ['label' => 'Other Deduction', 'type' => 'money'],
        'total_deductions' => ['label' => 'Total Deduction', 'type' => 'money'],
        'net_salary' => ['label' => 'Net Salary', 'type' => 'money'],
        'comment' => ['label' => 'Comment', 'type' => 'text'],
        'signature' => ['label' => 'Signature', 'type' => 'signature'],
    ];

    public const DEFAULT_COLUMNS = [
        'serial',
        'employee_id',
        'employee_name',
        'department',
        'payment_method',
        'payment_details',
        'basic_salary',
        'gross_salary',
        'total_deductions',
        'net_salary',
        'signature',
    ];

    public static function columnKeys(): array
    {
        return array_keys(self::COLUMNS);
    }

    public function build(PayrollRun $run, array $requestedColumns): PdfBuilder
    {
        $columns = $this->columns($requestedColumns);
        $items = $this->items($run);
        $paymentMethods = $this->paymentMethodLabels($items);
        $rows = $items->map(fn (PayrollItem $item, int $index): array => $this->row($item, $index + 1, $paymentMethods));
        $currency = $this->currencyCode();

        return Pdf::view('hrm::pdf.payroll-salary-sheet', [
            'run' => $run,
            'columns' => $columns,
            'rows' => $rows,
            'totals' => $this->totals($items),
            'currency' => $currency,
            'generatedAt' => now(business_timezone()),
        ])->driver('dompdf')->format(count($columns) > 12 ? 'a3' : 'a4')->landscape();
    }

    public function preview(PayrollRun $run, array $requestedColumns, int $page = 1, int $perPage = 10): array
    {
        $columns = $this->columns($requestedColumns);
        $paginator = $this->previewItems($run, $page, $perPage);
        $items = collect($paginator->items());
        $paymentMethods = $this->paymentMethodLabels($items);
        $currency = $this->currencyCode();
        $previewRows = $items
            ->map(fn (PayrollItem $item, int $index): array => $this->row($item, (($paginator->currentPage() - 1) * $paginator->perPage()) + $index + 1, $paymentMethods))
            ->map(fn (array $row): array => collect($columns)->mapWithKeys(function (array $column) use ($row, $currency): array {
                $value = $row[$column['key']] ?? '';
                if ($column['type'] === 'money') {
                    $value = format_currency($value, $currency, ['symbol' => false]);
                }

                return [$column['key'] => $value];
            })->all())
            ->values();

        return [
            'columns' => $columns,
            'rows' => $previewRows,
            'showing' => $previewRows->count(),
            'total_employees' => $paginator->total(),
            'currency' => $currency,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
        ];
    }

    public function filename(PayrollRun $run): string
    {
        return sprintf(
            'salary-sheet-%s-%s-to-%s.pdf',
            $run->frequency,
            $run->period_start->format('Y-m-d'),
            $run->period_end->format('Y-m-d'),
        );
    }

    private function columns(array $requestedColumns): array
    {
        $selected = array_flip($requestedColumns);

        return collect(self::COLUMNS)
            ->filter(fn (array $column, string $key): bool => isset($selected[$key]))
            ->map(fn (array $column, string $key): array => ['key' => $key, ...$column])
            ->values()
            ->all();
    }

    private function row(PayrollItem $item, int $serial, Collection $paymentMethods): array
    {
        $employee = $item->employee;
        $paymentDetails = is_array($employee?->salary_payment_details) ? $employee->salary_payment_details : [];
        $methodKey = (string) $employee?->salary_payment_method;

        return [
            'serial' => $serial,
            'employee_id' => $employee?->employee_number ?: '-',
            'employee_name' => $employee?->name ?: '-',
            'department' => $employee?->department?->name ?: '-',
            'designation' => $employee?->designation?->name ?: '-',
            'work_location' => $employee?->branch?->name ?: '-',
            'payment_method' => $paymentMethods->get($methodKey) ?: $this->label($methodKey),
            'payment_details' => $this->paymentDetails($paymentDetails),
            'basic_salary' => (float) $item->basic_salary,
            'allowances' => (float) $item->allowances,
            'overtime_pay' => (float) $item->overtime_pay,
            'bonus' => (float) $item->bonus,
            'gross_salary' => (float) $item->gross_salary,
            'attendance_deduction' => (float) $item->attendance_deduction,
            'unpaid_leave_deduction' => (float) $item->unpaid_leave_deduction,
            'late_deduction' => (float) $item->late_deduction,
            'advance_deduction' => (float) $item->advance_deduction,
            'other_deduction' => (float) $item->other_deduction,
            'total_deductions' => $this->itemDeductions($item),
            'net_salary' => (float) $item->net_salary,
            'comment' => $item->notes ?: '-',
            'signature' => '',
        ];
    }

    private function paymentMethodLabels(Collection $items): Collection
    {
        $keys = $items
            ->pluck('employee.salary_payment_method')
            ->filter()
            ->unique()
            ->values();

        return PaymentMethod::withTrashed()
            ->whereIn('key', $keys)
            ->pluck('name', 'key');
    }

    private function items(PayrollRun $run): Collection
    {
        $run->loadMissing([
            'items.employee.department:id,name',
            'items.employee.designation:id,name',
            'items.employee.branch:id,name',
            'approvedBy:id,name',
            'paidBy:id,name',
        ]);

        return $run->items
            ->sortBy(fn (PayrollItem $item): string => (string) $item->employee?->name, SORT_NATURAL | SORT_FLAG_CASE)
            ->values();
    }

    private function previewItems(PayrollRun $run, int $page, int $perPage): LengthAwarePaginator
    {
        return PayrollItem::query()
            ->where('hrm_payroll_items.run_id', $run->id)
            ->leftJoin('hrm_employees as preview_employee', 'preview_employee.id', '=', 'hrm_payroll_items.employee_id')
            ->select('hrm_payroll_items.*')
            ->with([
                'employee.department:id,name',
                'employee.designation:id,name',
                'employee.branch:id,name',
            ])
            ->orderBy('preview_employee.name')
            ->orderBy('hrm_payroll_items.id')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    private function totals(Collection $items): array
    {
        return [
            'basic_salary' => (float) $items->sum('basic_salary'),
            'allowances' => (float) $items->sum('allowances'),
            'overtime_pay' => (float) $items->sum('overtime_pay'),
            'bonus' => (float) $items->sum('bonus'),
            'gross_salary' => (float) $items->sum('gross_salary'),
            'attendance_deduction' => (float) $items->sum('attendance_deduction'),
            'unpaid_leave_deduction' => (float) $items->sum('unpaid_leave_deduction'),
            'late_deduction' => (float) $items->sum('late_deduction'),
            'advance_deduction' => (float) $items->sum('advance_deduction'),
            'other_deduction' => (float) $items->sum('other_deduction'),
            'total_deductions' => (float) $items->sum(fn (PayrollItem $item): float => $this->itemDeductions($item)),
            'net_salary' => (float) $items->sum('net_salary'),
        ];
    }

    private function itemDeductions(PayrollItem $item): float
    {
        return (float) $item->attendance_deduction
            + (float) $item->unpaid_leave_deduction
            + (float) $item->late_deduction
            + (float) $item->advance_deduction
            + (float) $item->other_deduction;
    }

    private function paymentDetails(array $details): string
    {
        $provider = trim((string) ($details['primary_info'] ?? ''));
        $account = trim((string) ($details['secondary_info'] ?? ''));
        $summary = collect([$provider, $account])->filter()->implode("\n");

        return $summary !== '' ? $summary : '-';
    }

    private function label(string $value): string
    {
        return $value === '' ? '-' : str($value)->replace(['_', '-'], ' ')->title()->toString();
    }

    private function currencyCode(): string
    {
        $configured = strtoupper((string) data_get(site_settings('site_settings', [], null, true), 'currency'));

        return $configured ?: (Currency::query()->active()->where('is_base', true)->value('code') ?: 'USD');
    }
}
