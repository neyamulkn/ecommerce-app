<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\HRM\Models\Attendance;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\Holiday;

class HolidayController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $year = (int) $request->input('year', now(business_timezone())->year);

        $holidays = Holiday::query()
            ->with('branch:id,name')
            ->where(function ($query) use ($year) {
                $query->whereYear('date', $year)->orWhere('is_recurring', true);
            })
            ->get()
            ->map(function (Holiday $holiday) use ($year) {
                if ($holiday->is_recurring && (int) $holiday->date->year !== $year) {
                    $spanDays = $holiday->date->diffInDays($holiday->end_date);

                    $projected = clone $holiday;
                    $projected->date = $holiday->date->copy()->year($year);
                    $projected->end_date = $projected->date->copy()->addDays($spanDays);

                    return $projected;
                }

                return $holiday;
            })
            ->sortBy('date')
            ->values();

        return ApiResponse::success($holidays);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:190',
            'date' => 'required|date',
            'end_date' => 'nullable|date|after_or_equal:date',
            'branch_id' => 'nullable|exists:hrm_branches,id',
            'is_optional' => 'sometimes|boolean',
            'is_recurring' => 'sometimes|boolean',
        ]);

        $data['end_date'] = $data['end_date'] ?? $data['date'];

        $holiday = Holiday::create($data);
        $this->markAttendanceForHoliday($holiday);

        return ApiResponse::success($holiday, 'Holiday created.', 201);
    }

    public function update(Request $request, Holiday $holiday): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:190',
            'date' => 'sometimes|required|date',
            'end_date' => 'nullable|date|after_or_equal:date',
            'branch_id' => 'nullable|exists:hrm_branches,id',
            'is_optional' => 'sometimes|boolean',
            'is_recurring' => 'sometimes|boolean',
        ]);

        $data['end_date'] = $data['end_date'] ?? $data['date'] ?? $holiday->date->toDateString();

        $holiday->update($data);
        $this->markAttendanceForHoliday($holiday);

        return ApiResponse::success($holiday, 'Holiday updated.');
    }

    public function destroy(Holiday $holiday): JsonResponse
    {
        $holiday->delete();

        return ApiResponse::success(null, 'Holiday deleted.');
    }

    /**
     * Automation: mark attendance as "holiday" for every active employee (or
     * employees of the holiday's branch) so daily/monthly attendance views
     * don't show a public holiday as an unmarked/absent day. Only fills days
     * that have no attendance record yet, never overwrites real attendance.
     */
    private function markAttendanceForHoliday(Holiday $holiday): void
    {
        if ($holiday->is_optional) {
            return;
        }

        $employeeIds = Employee::query()
            ->whereIn('status', ['active', 'probation', 'on_notice'])
            ->when($holiday->branch_id, fn ($q, $branchId) => $q->where('branch_id', $branchId))
            ->pluck('id');

        $cursor = $holiday->date->copy();
        $end = $holiday->end_date ?? $holiday->date;

        while ($cursor->lessThanOrEqualTo($end)) {
            $date = $cursor->toDateString();

            $employeeIds->each(function (int $employeeId) use ($date): void {
                Attendance::firstOrCreate(
                    ['employee_id' => $employeeId, 'date' => $date],
                    ['status' => 'holiday', 'source' => 'manual']
                );
            });

            $cursor->addDay();
        }
    }
}
