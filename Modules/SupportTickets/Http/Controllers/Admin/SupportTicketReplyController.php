<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\SupportTickets\Http\Requests\SupportTicketReplyIndexRequest;
use Modules\SupportTickets\Http\Requests\SupportTicketReplyRequest;
use Modules\SupportTickets\Http\Resources\SupportTicketReplyResource;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketReply;
use Modules\SupportTickets\Services\SupportTicketService;

class SupportTicketReplyController extends Controller
{
    public function __construct(private readonly SupportTicketService $service) {}

    public function index(SupportTicketReplyIndexRequest $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);
        $replies = $this->service->replies($ticket, (int) $request->validated('per_page', 30), $request->user());

        return ApiResponse::paginated(
            $replies,
            SupportTicketReplyResource::collection($replies->getCollection()),
        );
    }

    public function store(SupportTicketReplyRequest $request, SupportTicket $ticket): JsonResponse
    {
        $reply = $this->service->addReply(
            $ticket,
            $request->validated(),
            $request->user(),
            $request->file('attachments', []),
        );

        return ApiResponse::success(new SupportTicketReplyResource($reply), 'Reply added.', 201);
    }

    public function update(SupportTicketReplyRequest $request, SupportTicket $ticket, SupportTicketReply $reply): JsonResponse
    {
        $updated = $this->service->updateReply(
            $ticket,
            $reply,
            $request->validated(),
            $request->user(),
            $request->file('attachments', []),
            $request->validated('remove_attachment_ids', []),
        );

        return ApiResponse::success(new SupportTicketReplyResource($updated), 'Reply updated.');
    }

    public function destroy(Request $request, SupportTicket $ticket, SupportTicketReply $reply): JsonResponse
    {
        Gate::forUser($request->user())->authorize('deleteReply', [$ticket, $reply]);
        $this->service->deleteReply($ticket, $reply, $request->user());

        return ApiResponse::success(null, 'Reply deleted.');
    }
}
