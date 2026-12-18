<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\ActivityTimelineResource;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\SupportTickets\Http\Requests\SupportTicketActivityIndexRequest;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Services\SupportTicketService;

class SupportTicketActivityController extends Controller
{
    public function __construct(private readonly SupportTicketService $service) {}

    public function __invoke(SupportTicketActivityIndexRequest $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);
        $activity = $this->service->activity($ticket, (int) $request->validated('per_page', 25));

        return ApiResponse::paginated(
            $activity,
            ActivityTimelineResource::collection($activity->getCollection()),
        );
    }
}
