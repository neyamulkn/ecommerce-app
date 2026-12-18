<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\HRM\Http\Requests\StoreLeaveTypeRequest;
use Modules\HRM\Http\Requests\UpdateLeaveTypeRequest;
use Modules\HRM\Models\LeaveType;
use Modules\HRM\Services\LeaveTypeService;

class LeaveTypeController extends Controller
{
    public function __construct(private readonly LeaveTypeService $leaveTypes) {}

    public function index(): JsonResponse
    {
        return ApiResponse::success(LeaveType::query()->orderBy('name')->get());
    }

    public function store(StoreLeaveTypeRequest $request): JsonResponse
    {
        return ApiResponse::success($this->leaveTypes->create($request->validated()), 'Leave type created and activated.', 201);
    }

    public function update(UpdateLeaveTypeRequest $request, LeaveType $leaveType): JsonResponse
    {
        return ApiResponse::success($this->leaveTypes->update($leaveType, $request->validated()), 'Leave type updated.');
    }

    public function destroy(LeaveType $leaveType): JsonResponse
    {
        $leaveType->delete();

        return ApiResponse::success(null, 'Leave type deleted.');
    }
}
