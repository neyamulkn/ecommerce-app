<?php

namespace Modules\TaskManagement\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\TaskManagement\Http\Requests\TaskStaffPerformanceRequest;
use Modules\TaskManagement\Services\TaskManagementReportService;

class TaskManagementReportController extends Controller
{
    public function __construct(private readonly TaskManagementReportService $reports)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        return ApiResponse::success($this->reports->reports($request->all(), $request->user()));
    }

    public function staffPerformance(TaskStaffPerformanceRequest $request, User $staff): JsonResponse
    {
        abort_unless($staff->user_type === 'admin', 404);

        return ApiResponse::success($this->reports->staffDetails($staff, $request->validated(), $request->user()));
    }

    public function staffOverview(TaskStaffPerformanceRequest $request): JsonResponse
    {
        return ApiResponse::success($this->reports->staffOverview($request->validated(), $request->user()));
    }
}
