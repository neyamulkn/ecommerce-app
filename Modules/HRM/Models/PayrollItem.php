<?php

namespace Modules\HRM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PayrollItem extends Model
{
    protected $table = 'hrm_payroll_items';

    protected $fillable = [
        'run_id',
        'employee_id',
        'basic_salary',
        'allowances',
        'attendance_deduction',
        'unpaid_leave_deduction',
        'late_deduction',
        'overtime_pay',
        'bonus',
        'advance_deduction',
        'other_deduction',
        'gross_salary',
        'net_salary',
        'notes',
    ];

    protected $casts = [
        'basic_salary' => 'decimal:2',
        'allowances' => 'decimal:2',
        'attendance_deduction' => 'decimal:2',
        'unpaid_leave_deduction' => 'decimal:2',
        'late_deduction' => 'decimal:2',
        'overtime_pay' => 'decimal:2',
        'bonus' => 'decimal:2',
        'advance_deduction' => 'decimal:2',
        'other_deduction' => 'decimal:2',
        'gross_salary' => 'decimal:2',
        'net_salary' => 'decimal:2',
    ];

    public function run(): BelongsTo
    {
        return $this->belongsTo(PayrollRun::class, 'run_id');
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function salaryAdvances(): HasMany
    {
        return $this->hasMany(SalaryAdvance::class, 'payroll_item_id');
    }
}
