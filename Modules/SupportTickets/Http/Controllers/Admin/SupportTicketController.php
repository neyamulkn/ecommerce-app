<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Modules\SupportTickets\Http\Requests\SupportTicketBulkActionRequest;
use Modules\SupportTickets\Http\Requests\SupportTicketRequest;
use Modules\SupportTickets\Http\Resources\SupportTicketAttachmentResource;
use Modules\SupportTickets\Http\Resources\SupportTicketResource;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;
use Modules\SupportTickets\Services\SupportTicketService;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SupportTicketController extends Controller
{
    public function __construct(
        private readonly SupportTicketService $service,
        private readonly SupportTicketAttachmentService $attachments,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:50'],
            'priority' => ['nullable', 'string', 'max:50'],
            'module' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'integer'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'scope' => ['nullable', Rule::in(['my'])],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);
        $items = $this->service->list($filters, $request->user());

        return ApiResponse::success([
            'items' => SupportTicketResource::collection($items->items()),
            'meta' => ApiResponse::paginationMeta($items),
            'scope_counts' => $this->service->statusCounts($filters, $request->user()),
        ]);
    }

    public function formOptions(): JsonResponse
    {
        return ApiResponse::success($this->service->formOptions());
    }

    public function store(SupportTicketRequest $request): JsonResponse
    {
        $ticket = $this->service->create($request->validated(), $request->user());

        return ApiResponse::success(new SupportTicketResource($ticket), 'Ticket created successfully.', 201);
    }

    public function show(Request $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);

        return ApiResponse::success(new SupportTicketResource($this->service->find($ticket->id, $request->user())));
    }

    public function update(SupportTicketRequest $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);
        $updated = $this->service->update($ticket, $request->validated(), $request->user());

        return ApiResponse::success(new SupportTicketResource($updated), 'Ticket updated successfully.');
    }

    public function destroy(SupportTicket $ticket): JsonResponse
    {
        Gate::forUser(request()->user())->authorize('view', $ticket);
        $this->service->delete($ticket, request()->user());

        return ApiResponse::success(null, 'Ticket deleted successfully.');
    }

    public function updateStatus(Request $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);
        $validated = $request->validate([
            'status' => ['required', Rule::in(['open', 'in_progress', 'awaiting_response', 'pending', 'resolved', 'closed'])],
        ]);
        $updated = $this->service->changeStatus($ticket, $validated['status'], $request->user());

        return ApiResponse::success(new SupportTicketResource($updated), 'Status updated.');
    }

    public function assign(Request $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);
        $validated = $request->validate([
            'assignee_ids' => ['sometimes', 'array', 'max:10'],
            'assignee_ids.*' => ['required', 'integer', 'distinct', 'exists:users,id'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
        ]);
        $assigneeIds = $validated['assignee_ids'] ?? array_filter([$validated['assigned_to'] ?? null]);
        $updated = $this->service->assign($ticket, $assigneeIds, $request->user());

        return ApiResponse::success(new SupportTicketResource($updated), 'Ticket assigned.');
    }

    public function attachMedia(Request $request, SupportTicket $ticket): JsonResponse
    {
        Gate::forUser($request->user())->authorize('view', $ticket);
        $validated = $request->validate([
            'media_ids' => ['required', 'array', 'min:1', 'max:20'],
            'media_ids.*' => ['required', 'integer', 'distinct', 'exists:media,id'],
        ]);
        $attachments = $this->service->attachMedia($ticket, $validated['media_ids'], $request->user());

        return ApiResponse::success(
            SupportTicketAttachmentResource::collection($attachments),
            'Attachments added.',
        );
    }

    public function removeAttachment(SupportTicket $ticket, SupportTicketAttachment $attachment): JsonResponse
    {
        Gate::forUser(request()->user())->authorize('view', $ticket);
        $this->service->removeAttachment($ticket, $attachment);

        return ApiResponse::success(null, 'Attachment removed.');
    }

    public function downloadAttachment(
        SupportTicket $ticket,
        SupportTicketAttachment $attachment,
    ): StreamedResponse {
        Gate::forUser(request()->user())->authorize('view', $ticket);
        abort_unless($attachment->ticket_id === $ticket->id, 404);

        return $this->attachments->download($attachment);
    }

    public function bulkAction(SupportTicketBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $permission = $payload['action'] === 'delete_resolved'
            ? 'support-tickets-delete'
            : 'support-tickets-status';

        abort_unless(
            $request->user()?->isSuperAdmin() || $request->user()?->hasPermission($permission),
            403,
            'You are not allowed to perform this bulk action.',
        );

        $result = $this->service->bulkAction($payload, $request->user());

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} tickets updated; {$result['skipped_count']} skipped.",
        );
    }
}
