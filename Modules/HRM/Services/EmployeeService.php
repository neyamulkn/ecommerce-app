<?php

namespace Modules\HRM\Services;

use App\Models\InstalledPackage;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\EmployeeTransfer;

class EmployeeService
{
    public function create(array $data, ?int $actorId = null): Employee
    {
        return DB::transaction(function () use ($data, $actorId): Employee {
            $data['employee_number'] = $data['employee_number'] ?? $this->generateEmployeeNumber();
            $data['user_id'] = $this->resolveStaffAccess($data, null);

            $employee = Employee::create($this->employeeAttributes($data));

            $this->logActivity($employee, 'created', 'Employee profile created.', null, $actorId);

            return $employee;
        });
    }

    public function update(Employee $employee, array $data, ?int $actorId = null): Employee
    {
        return DB::transaction(function () use ($employee, $data, $actorId): Employee {
            $data['user_id'] = $this->resolveStaffAccess($data, $employee);

            $employee->update($this->employeeAttributes($data, $employee));

            $this->logActivity($employee, 'updated', 'Employee profile updated.', null, $actorId);

            return $employee->refresh();
        });
    }

    /**
     * Detects a likely-duplicate staff account by email/phone so the UI can warn
     * the admin without hard-blocking employee creation (spec: warn, don't block).
     */
    public function duplicateStaffWarning(array $data, ?Employee $ignoreLinkedTo = null): ?string
    {
        $email = $data['personal_email'] ?? null;
        $phone = $data['phone'] ?? null;

        if (empty($email) && empty($phone)) {
            return null;
        }

        $match = User::query()
            ->where('user_type', 'admin')
            ->when($ignoreLinkedTo?->user_id, fn ($q) => $q->whereKeyNot($ignoreLinkedTo->user_id))
            ->where(function ($query) use ($email, $phone): void {
                $query->when($email, fn ($q) => $q->orWhere('email', $email));
                $query->when($phone, fn ($q) => $q->orWhere('phone', $phone));
            })
            ->first();

        if (! $match) {
            return null;
        }

        return "A staff account ({$match->name}, {$match->email}) already matches this email/phone. Consider linking to that account instead of creating a duplicate.";
    }

    public function transfer(Employee $employee, array $data, ?int $actorId = null): EmployeeTransfer
    {
        return DB::transaction(function () use ($employee, $data, $actorId): EmployeeTransfer {
            $transfer = $employee->transfers()->create([
                'type' => $data['type'],
                'from_department_id' => $employee->department_id,
                'to_department_id' => array_key_exists('to_department_id', $data) ? $data['to_department_id'] : $employee->department_id,
                'from_designation_id' => $employee->designation_id,
                'to_designation_id' => array_key_exists('to_designation_id', $data) ? $data['to_designation_id'] : $employee->designation_id,
                'effective_date' => $data['effective_date'],
                'reason' => $data['reason'] ?? null,
                'created_by' => $actorId,
            ]);

            $employee->update([
                'department_id' => $transfer->to_department_id,
                'designation_id' => $transfer->to_designation_id,
            ]);

            $label = $data['type'] === 'promotion' ? 'Promoted' : 'Transferred';
            $this->logActivity($employee, $data['type'], "{$label} effective {$data['effective_date']}.", [
                'from_department_id' => $transfer->from_department_id,
                'to_department_id' => $transfer->to_department_id,
                'from_designation_id' => $transfer->from_designation_id,
                'to_designation_id' => $transfer->to_designation_id,
            ], $actorId);

            return $transfer;
        });
    }

    public function resign(Employee $employee, array $data, ?int $actorId = null): Employee
    {
        $employee->update([
            'status' => 'resigned',
            'resigned_at' => $data['resigned_at'] ?? now(),
            'resignation_reason' => $data['reason'] ?? null,
            'exit_note' => $data['exit_note'] ?? null,
        ]);

        if (! empty($data['disable_login']) && $employee->user_id) {
            $employee->user()->update(['status' => 'inactive']);
        }

        $this->logActivity($employee, 'resigned', $data['reason'] ?? 'Employee resigned.', null, $actorId);

        return $employee->refresh();
    }

    public function terminate(Employee $employee, array $data, ?int $actorId = null): Employee
    {
        $employee->update([
            'status' => 'terminated',
            'resigned_at' => $data['resigned_at'] ?? now(),
            'termination_reason' => $data['reason'] ?? null,
            'exit_note' => $data['exit_note'] ?? null,
        ]);

        if (! empty($data['disable_login']) && $employee->user_id) {
            $employee->user()->update(['status' => 'inactive']);
        }

        $this->logActivity($employee, 'terminated', $data['reason'] ?? 'Employee terminated.', null, $actorId);

        return $employee->refresh();
    }

    public function reactivate(Employee $employee, ?int $actorId = null): Employee
    {
        $employee->update([
            'status' => 'active',
            'resigned_at' => null,
            'resignation_reason' => null,
            'termination_reason' => null,
            'exit_note' => null,
        ]);

        $this->logActivity($employee, 'reactivated', 'Employee reactivated.', null, $actorId);

        return $employee->refresh();
    }

    public function logActivity(Employee $employee, string $action, ?string $description = null, ?array $meta = null, ?int $actorId = null): void
    {
        $employee->activityLogs()->create([
            'actor_id' => $actorId,
            'action' => $action,
            'description' => $description,
            'meta' => $meta,
            'created_at' => now(),
        ]);
    }

    private function resolveStaffAccess(array $data, ?Employee $employee): ?int
    {
        $mode = $data['staff_access_mode'] ?? ($employee ? ($employee->user_id ? 'linked' : 'none') : 'none');

        if ($mode === 'linked') {
            return $employee?->user_id;
        }

        if ($mode === 'link') {
            return $data['staff_user_id'] ?? null;
        }

        if ($mode === 'create') {
            return $this->createStaffAccount($data)->id;
        }

        return null;
    }

    private function createStaffAccount(array $data): User
    {
        $email = $data['staff_email'] ?? $data['personal_email'] ?? null;

        return tap(User::create([
            'name' => $data['staff_name'] ?? $data['name'],
            'email' => $email,
            'phone' => $data['phone'] ?? null,
            'password' => Hash::make($data['staff_password']),
            'user_type' => 'admin',
            'status' => 'active',
        ]), function (User $user) use ($data): void {
            if (! empty($data['staff_role_ids'])) {
                $user->roles()->sync($data['staff_role_ids']);
            }
        });
    }

    private function generateEmployeeNumber(): string
    {
        $prefix = trim((string) ($this->settings()['general']['employee_id_prefix'] ?? 'EMP')) ?: 'EMP';
        $next = Employee::query()->max('id') + 1;

        do {
            $candidate = $prefix.'-'.str_pad((string) $next, 4, '0', STR_PAD_LEFT);
            $next++;
        } while (Employee::query()->where('employee_number', $candidate)->exists());

        return $candidate;
    }

    private function settings(): array
    {
        $module = InstalledPackage::query()->where('slug', 'hrm')->first();
        $defaultsPath = base_path('Modules/HRM/Config/settings.php');
        $defaults = is_file($defaultsPath) ? require $defaultsPath : [];

        return array_replace_recursive($defaults, is_array($module?->settings) ? $module->settings : []);
    }

    private function employeeAttributes(array $data, ?Employee $employee = null): array
    {
        $fillable = (new Employee)->getFillable();

        $attributes = array_intersect_key($data, array_flip($fillable));

        if (array_key_exists('photo', $data) && $data['photo'] === null && $employee?->photo) {
            Storage::disk('public')->delete($employee->photo);
        }

        return $attributes;
    }
}
