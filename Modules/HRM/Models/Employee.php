<?php

namespace Modules\HRM\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Employee extends Model
{
    use SoftDeletes;

    protected $table = 'hrm_employees';

    protected $fillable = [
        'user_id',
        'employee_number',
        'photo',
        'name',
        'phone',
        'personal_email',
        'date_of_birth',
        'gender',
        'nationality',
        'blood_group',
        'marital_status',
        'department_id',
        'designation_id',
        'branch_id',
        'reporting_manager_id',
        'employment_type_id',
        'joining_date',
        'probation_end_date',
        'contract_end_date',
        'shift_id',
        'work_mode',
        'status',
        'present_address',
        'present_country_id',
        'present_country',
        'present_state',
        'present_city',
        'present_postal_code',
        'same_address',
        'permanent_address',
        'permanent_country_id',
        'permanent_country',
        'permanent_state',
        'permanent_city',
        'permanent_postal_code',
        'emergency_contact_name',
        'emergency_relationship',
        'emergency_phone',
        'emergency_whatsapp',
        'emergency_address',
        'emergency_notes',
        'salary_grade_id',
        'basic_salary',
        'allowances',
        'gross_salary',
        'payment_frequency',
        'salary_payment_method',
        'salary_payment_details',
        'resigned_at',
        'resignation_reason',
        'termination_reason',
        'exit_note',
    ];

    protected $casts = [
        'same_address' => 'boolean',
        'date_of_birth' => 'date',
        'joining_date' => 'date',
        'probation_end_date' => 'date',
        'contract_end_date' => 'date',
        'resigned_at' => 'datetime',
        'allowances' => 'array',
        'salary_payment_details' => 'array',
        'basic_salary' => 'decimal:2',
        'gross_salary' => 'decimal:2',
    ];

    protected $appends = [
        'photo_url',
        'login_access_type',
    ];

    public function getPhotoUrlAttribute(): ?string
    {
        if (empty($this->photo)) {
            return null;
        }

        if (filter_var($this->photo, FILTER_VALIDATE_URL)) {
            return $this->photo;
        }

        return asset('storage/'.ltrim($this->photo, '/'));
    }

    public function getLoginAccessTypeAttribute(): string
    {
        return $this->user_id ? 'linked' : 'none';
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function designation(): BelongsTo
    {
        return $this->belongsTo(Designation::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function employmentType(): BelongsTo
    {
        return $this->belongsTo(EmploymentType::class);
    }

    public function salaryGrade(): BelongsTo
    {
        return $this->belongsTo(SalaryGrade::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function reportingManager(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'reporting_manager_id');
    }

    public function directReports(): HasMany
    {
        return $this->hasMany(Employee::class, 'reporting_manager_id');
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class);
    }

    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class);
    }

    public function leaveBalances(): HasMany
    {
        return $this->hasMany(LeaveBalance::class);
    }

    public function payrollItems(): HasMany
    {
        return $this->hasMany(PayrollItem::class);
    }

    public function salaryAdvances(): HasMany
    {
        return $this->hasMany(SalaryAdvance::class);
    }

    public function attendanceCorrections(): HasMany
    {
        return $this->hasMany(AttendanceCorrection::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(EmployeeDocument::class);
    }

    public function qualifications(): HasMany
    {
        return $this->hasMany(EmployeeQualification::class);
    }

    public function transfers(): HasMany
    {
        return $this->hasMany(EmployeeTransfer::class)->latest('effective_date');
    }

    public function activityLogs(): HasMany
    {
        return $this->hasMany(EmployeeActivityLog::class)->latest('created_at');
    }

    public function scopeSearch(Builder $query, ?string $term): Builder
    {
        if (empty($term)) {
            return $query;
        }

        return $query->where(function (Builder $q) use ($term): void {
            $q->where('name', 'like', "%{$term}%")
                ->orWhere('employee_number', 'like', "%{$term}%")
                ->orWhere('phone', 'like', "%{$term}%")
                ->orWhere('personal_email', 'like', "%{$term}%");
        });
    }
}
