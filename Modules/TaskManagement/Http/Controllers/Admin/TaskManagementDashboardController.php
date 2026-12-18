<?php

namespace Modules\TaskManagement\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\TaskManagement\Services\TaskManagementDashboardService;

class TaskManagementDashboardController extends Controller
{
    public function __construct(private readonly TaskManagementDashboardService $dashboard)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        return ApiResponse::success($this->dashboard->currentSnapshot($request->user()));
    }
}
