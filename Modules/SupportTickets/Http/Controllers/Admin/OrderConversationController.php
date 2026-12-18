<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\SupportTickets\Http\Requests\OrderConversationMessageRequest;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Services\OrderConversationService;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Staff's view of the conversation about an order, on the order's own page, and writing to the customer. */
class OrderConversationController extends Controller
{
    public function __construct(private readonly OrderConversationService $conversations) {}

    /** Which of these orders (e.g. a list page) have a customer waiting for our answer, for a badge. */
    public function waiting(Request $request): JsonResponse
    {
        $ids = $request->validate(['ids' => ['required', 'array', 'max:200'], 'ids.*' => ['integer']])['ids'];
        $orders = EcommerceOrder::query()->whereKey($ids)->get(['id', 'order_number', 'assigned_to', 'customer_id'])
            ->filter(fn (EcommerceOrder $order) => $this->visible($request, $order));

        return ApiResponse::success(['ids' => $this->conversations->waitingForReply($orders)], 'Waiting conversations loaded.');
    }

    public function show(Request $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureVisible($request, $order);

        return ApiResponse::success($this->conversations->forStaff($order), 'Conversation loaded.');
    }

    public function store(OrderConversationMessageRequest $request, EcommerceOrder $order): JsonResponse
    {
        $this->ensureVisible($request, $order);
        abort_if(blank($order->customer_email) && ! $request->boolean('is_internal'), 422, 'This order has no customer email to reply to.');

        $this->conversations->staffMessage(
            $request->user(),
            $order,
            (string) $request->validated('message', ''),
            $request->boolean('is_internal'),
            $request->file('attachments', []),
        );

        return ApiResponse::success(
            $this->conversations->forStaff($order),
            $request->boolean('is_internal') ? 'Internal note added.' : 'Message sent to the customer.',
            201,
        );
    }

    public function download(Request $request, EcommerceOrder $order, int $attachment, SupportTicketAttachmentService $files): StreamedResponse
    {
        $this->ensureVisible($request, $order);
        $file = SupportTicketAttachment::query()->whereKey($attachment)->whereIn('ticket_id', $this->conversations->tickets($order)->pluck('id'))->firstOrFail();

        return $files->download($file);
    }

    private function ensureVisible(Request $request, EcommerceOrder $order): void
    {
        abort_unless($this->visible($request, $order), 404);
    }

    /** Staff who may see all orders, or this one assigned to them (same rule as the orders page). */
    private function visible(Request $request, EcommerceOrder $order): bool
    {
        $user = $request->user();

        return (bool) ($user?->isSuperAdmin() || $user?->hasPermission('ecommerce-orders'))
            || ((int) $order->assigned_to === (int) $user?->id);
    }
}
