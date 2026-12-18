<?php

namespace Modules\HRM\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\Shift;

class ShiftService
{
    public function create(array $data): Shift
    {
        return Shift::create($data);
    }

    public function update(Shift $shift, array $data): Shift
    {
        $shift->update($data);

        return $shift->refresh()->loadCount('employees');
    }

    public function delete(Shift $shift): void
    {
        if ($shift->employees()->exists()) {
            throw ValidationException::withMessages([
                'shift' => 'This shift is assigned to employees. Reassign them or deactivate the shift instead.',
            ]);
        }

        $shift->delete();
    }

    public function assign(Shift $shift, array $data): int
    {
        if (! $shift->is_active) {
            throw ValidationException::withMessages([
                'shift' => 'Inactive shifts cannot be assigned. Activate the shift first.',
            ]);
        }

        return $this->employeeQuery($data)->update(['shift_id' => $shift->id]);
    }

    public function unassign(array $data): int
    {
        return $this->employeeQuery($data)->update(['shift_id' => null]);
    }

    private function employeeQuery(array $data): Builder
    {
        return Employee::query()
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->when(
                ! empty($data['employee_ids']),
                fn (Builder $query) => $query->whereIn('id', $data['employee_ids']),
                fn (Builder $query) => $query->where('department_id', $data['department_id'])
            );
    }
}
