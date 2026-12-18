<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\SupportTickets\Services\SupportTicketDashboardService;

class SupportTicketDashboardController extends Controller
{
    public function __construct(private readonly SupportTicketDashboardService $dashboard)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        return ApiResponse::success($this->dashboard->snapshot($request->user()));
    }
}
