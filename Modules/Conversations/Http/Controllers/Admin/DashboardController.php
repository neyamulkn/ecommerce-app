<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Services\DashboardService;

class DashboardController extends Controller
{
    public function __construct(private readonly DashboardService $dashboard)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        return ApiResponse::success($this->dashboard->overview($request->user()?->id));
    }
}
