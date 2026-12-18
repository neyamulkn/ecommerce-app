<?php

namespace Modules\HRM\Services;

use Illuminate\Support\Str;
use Modules\HRM\Models\LeaveType;

class LeaveTypeService
{
    public function create(array $data): LeaveType
    {
        $data['code'] = $this->uniqueCode($data['name']);
        $data['is_active'] = true;

        return LeaveType::create($data);
    }

    public function update(LeaveType $leaveType, array $data): LeaveType
    {
        $leaveType->update($data);

        return $leaveType->refresh();
    }

    private function uniqueCode(string $name): string
    {
        $base = Str::upper(Str::slug($name));
        $base = Str::limit($base !== '' ? $base : 'LEAVE', 44, '');
        $code = $base;
        $suffix = 2;

        while (LeaveType::query()->where('code', $code)->exists()) {
            $code = Str::limit($base, 44 - strlen((string) $suffix), '').'-'.$suffix;
            $suffix++;
        }

        return $code;
    }
}
