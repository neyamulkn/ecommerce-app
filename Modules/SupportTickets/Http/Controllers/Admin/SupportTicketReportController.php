<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\SupportTickets\Http\Requests\SupportTicketReportRequest;
use Modules\SupportTickets\Services\SupportTicketReportService;

class SupportTicketReportController extends Controller
{
    public function __construct(private readonly SupportTicketReportService $reports) {}

    public function __invoke(SupportTicketReportRequest $request): JsonResponse
    {
        return ApiResponse::success($this->reports->report($request->validated(), $request->user()));
    }
}
