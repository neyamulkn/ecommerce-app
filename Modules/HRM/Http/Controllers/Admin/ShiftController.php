<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\HRM\Http\Requests\AssignShiftRequest;
use Modules\HRM\Http\Requests\SaveShiftRequest;
use Modules\HRM\Models\Shift;
use Modules\HRM\Services\ShiftService;

class ShiftController extends Controller
{
    public function __construct(private readonly ShiftService $shifts)
    {
    }

    public function index(): JsonResponse
    {
        return ApiResponse::success(Shift::query()->withCount('employees')->orderBy('start_time')->get());
    }

    public function store(SaveShiftRequest $request): JsonResponse
    {
        return ApiResponse::success($this->shifts->create($request->validated()), 'Shift created.', 201);
    }

    public function update(SaveShiftRequest $request, Shift $shift): JsonResponse
    {
        return ApiResponse::success($this->shifts->update($shift, $request->validated()), 'Shift updated.');
    }

    public function destroy(Shift $shift): JsonResponse
    {
        $this->shifts->delete($shift);

        return ApiResponse::success(null, 'Shift deleted.');
    }

    public function assign(AssignShiftRequest $request, Shift $shift): JsonResponse
    {
        $count = $this->shifts->assign($shift, $request->validated());

        return ApiResponse::success(['count' => $count], "Assigned shift to {$count} employee(s).");
    }

    public function unassign(AssignShiftRequest $request): JsonResponse
    {
        $count = $this->shifts->unassign($request->validated());

        return ApiResponse::success(['count' => $count], "Removed shift assignment from {$count} employee(s).");
    }
}
