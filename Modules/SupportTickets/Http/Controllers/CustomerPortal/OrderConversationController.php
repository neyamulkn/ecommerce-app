<?php

namespace Modules\SupportTickets\Http\Controllers\CustomerPortal;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Services\EcommerceCustomerOrderService;
use Modules\SupportTickets\Http\Requests\CustomerPortal\StoreSupportTicketReplyRequest;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Services\OrderConversationService;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;
use Modules\SupportTickets\Services\SupportTicketNotificationService;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The customer's conversation with us about one of their orders, on that order's page. */
class OrderConversationController extends Controller
{
    public function __construct(
        private readonly OrderConversationService $conversations,
        private readonly EcommerceCustomerOrderService $orders,
    ) {}

    public function show(Request $request, int $order, SupportTicketNotificationService $notifications): JsonResponse
    {
        $owned = $this->ownedOrder($request, $order);
        $notifications->customerViewed($request->user(), $this->conversations->tickets($owned));

        return response()->json(['success' => true, 'data' => $this->conversations->forCustomer($owned)]);
    }

    public function store(StoreSupportTicketReplyRequest $request, int $order): JsonResponse
    {
        $owned = $this->ownedOrder($request, $order);
        $this->conversations->customerMessage($request->user(), $owned, (string) $request->validated('message', ''), $request->file('attachments', []));

        return response()->json([
            'success' => true,
            'message' => 'Message sent. We usually reply within a working day.',
            'data' => $this->conversations->forCustomer($owned),
        ], 201);
    }

    public function download(Request $request, int $order, int $attachment, SupportTicketAttachmentService $files): StreamedResponse
    {
        $owned = $this->ownedOrder($request, $order);
        $file = SupportTicketAttachment::query()->whereKey($attachment)
            ->whereIn('ticket_id', $this->conversations->tickets($owned)->pluck('id'))
            // Files of internal notes stay with staff.
            ->where(fn ($query) => $query->whereNull('reply_id')->orWhereHas('reply', fn ($reply) => $reply->where('is_internal', false)))
            ->firstOrFail();

        return $files->download($file);
    }

    private function ownedOrder(Request $request, int $order): EcommerceOrder
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        return $this->orders->find($customer, $order);
    }
}
