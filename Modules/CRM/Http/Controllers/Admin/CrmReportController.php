<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\CRM\Http\Requests\CrmReportRequest;
use Modules\CRM\Http\Requests\CrmStaffPerformanceDetailRequest;
use Modules\CRM\Http\Requests\CrmStaffPerformanceRequest;
use Modules\CRM\Services\CrmReportService;

class CrmReportController extends Controller
{
    public function __construct(private readonly CrmReportService $reports) {}

    public function __invoke(CrmReportRequest $request): JsonResponse
    {
        return ApiResponse::success($this->reports->reports($request->validated(), $request->user()), 'CRM reports loaded successfully.');
    }

    public function staffPerformance(CrmStaffPerformanceRequest $request): JsonResponse
    {
        return ApiResponse::success(
            $this->reports->staffPerformancePage($request->validated(), $request->user()),
            'CRM staff performance loaded successfully.'
        );
    }

    public function staffPerformanceDetails(CrmStaffPerformanceDetailRequest $request, User $staff): JsonResponse
    {
        return ApiResponse::success(
            $this->reports->staffPerformanceDetails($staff, $request->validated(), $request->user()),
            'CRM staff lead performance details loaded successfully.'
        );
    }
}
