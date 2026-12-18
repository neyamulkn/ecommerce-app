<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\HRM\Services\DashboardService;

class HRMDashboardController extends Controller
{
    public function __invoke(DashboardService $dashboard): JsonResponse
    {
        return ApiResponse::success([
            'summary' => $dashboard->summary(),
            'action_required' => $dashboard->actionRequired(),
        ]);
    }
}
