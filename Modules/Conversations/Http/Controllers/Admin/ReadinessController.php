<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Conversations\Services\ReadinessService;

class ReadinessController extends Controller
{
    public function __invoke(ReadinessService $readiness): JsonResponse
    {
        return ApiResponse::success($readiness->report());
    }
}
