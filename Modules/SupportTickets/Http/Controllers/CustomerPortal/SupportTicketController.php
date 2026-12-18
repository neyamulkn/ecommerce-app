<?php

namespace Modules\SupportTickets\Http\Controllers\CustomerPortal;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\SupportTickets\Http\Requests\CustomerPortal\StoreSupportTicketReplyRequest;
use Modules\SupportTickets\Http\Requests\CustomerPortal\StoreSupportTicketRequest;
use Modules\SupportTickets\Http\Requests\CustomerPortal\SupportTicketListRequest;
use Modules\SupportTickets\Http\Resources\CustomerPortal\SupportTicketReplyResource;
use Modules\SupportTickets\Http\Resources\CustomerPortal\SupportTicketResource;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Services\CustomerPortalSupportTicketService;
use Modules\SupportTickets\Services\SupportTicketNotificationService;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SupportTicketController extends Controller
{
    public function __construct(private readonly CustomerPortalSupportTicketService $service) {}

    public function index(SupportTicketListRequest $request): JsonResponse
    {
        $tickets = $this->service->list($request->user(), $request->validated());

        return ApiResponse::paginated(
            $tickets,
            SupportTicketResource::collection($tickets->getCollection()),
            'Support tickets retrieved successfully.',
        );
    }

    public function formOptions(): JsonResponse
    {
        return ApiResponse::success($this->service->formOptions());
    }

    public function store(StoreSupportTicketRequest $request): JsonResponse
    {
        $ticket = $this->service->create(
            $request->user(),
            $request->validated(),
            $request->file('attachments', []),
        );

        return ApiResponse::success(
            new SupportTicketResource($ticket),
            'Support ticket created successfully.',
            201,
        );
    }

    public function show(Request $request, SupportTicket $ticket, SupportTicketNotificationService $notifications): JsonResponse
    {
        $owned = $this->service->find($request->user(), $ticket);
        $notifications->customerViewed($request->user(), [$owned]);

        return ApiResponse::success(new SupportTicketResource($owned));
    }

    public function reply(
        StoreSupportTicketReplyRequest $request,
        SupportTicket $ticket,
    ): JsonResponse {
        $reply = $this->service->reply(
            $request->user(),
            $ticket,
            $request->validated('message') ?? '',
            $request->file('attachments', []),
        );

        return ApiResponse::success(
            new SupportTicketReplyResource($reply),
            'Reply sent successfully.',
            201,
        );
    }

    public function close(Request $request, SupportTicket $ticket): JsonResponse
    {
        $closed = $this->service->close($request->user(), $ticket);

        return ApiResponse::success(
            new SupportTicketResource($closed),
            'Support ticket closed successfully.',
        );
    }

    public function downloadAttachment(
        Request $request,
        SupportTicket $ticket,
        SupportTicketAttachment $attachment,
    ): StreamedResponse {
        return $this->service->download($request->user(), $ticket, $attachment);
    }
}
