<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\CRM\Services\CrmDashboardService;

class CRMDashboardController extends Controller
{
    public function __invoke(Request $request, CrmDashboardService $dashboard): JsonResponse
    {
        return ApiResponse::success($dashboard->overview($request->user()));
    }
}
