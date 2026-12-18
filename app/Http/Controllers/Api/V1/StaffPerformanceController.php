<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StaffPerformanceRequest;
use App\Services\StaffPerformanceService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class StaffPerformanceController extends Controller
{
    public function __construct(private readonly StaffPerformanceService $service) {}

    public function __invoke(StaffPerformanceRequest $request): JsonResponse
    {
        return ApiResponse::success(
            $this->service->report($request->validated(), $request->user()),
            'Staff performance loaded successfully.'
        );
    }
}
