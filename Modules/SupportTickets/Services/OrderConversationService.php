<?php

namespace Modules\SupportTickets\Services;

use App\Models\Customer;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Models\SupportTicketReply;

/**
 * The conversation about one order, shown where the order is (the customer's order page, staff's order page)
 * and kept as support tickets so staff answer it with the usual inbox, assignment, notifications and reports.
 *
 * An order's tickets are those with `related_type = order` and its order number. They read as one thread in
 * time order; a message goes to the latest ticket still open, or starts a new one when there is none.
 */
class OrderConversationService
{
    public const RELATED_TYPE = 'order';

    /** Staff-started tickets carry no customer message of their own (their first reply is the message). */
    private const STAFF_SOURCE = 'order_staff';

    public function __construct(
        private readonly SupportTicketService $tickets,
        private readonly CustomerPortalSupportTicketService $portal,
    ) {}

    /** The thread as the customer sees it: their messages and our replies, never internal notes. */
    public function forCustomer(EcommerceOrder $order): array
    {
        return $this->thread($order, false);
    }

    /** The thread as staff see it, internal notes included and marked. */
    public function forStaff(EcommerceOrder $order): array
    {
        return $this->thread($order, true);
    }

    /** The customer writes about their order: a reply on the open ticket, or a new ticket. */
    public function customerMessage(User $user, EcommerceOrder $order, string $message, array $files = []): void
    {
        $open = $this->tickets($order)->first(fn (SupportTicket $ticket) => $ticket->status !== 'closed');

        if ($open) {
            // A ticket our team started may not be on the customer's record yet; the order is theirs (checked by
            // the caller), so its conversation is too.
            if ($user->customer && (int) $open->customer_id !== (int) $user->customer->id) {
                $open->update(['customer_id' => $user->customer->id]);
            }

            $this->portal->reply($user, $open, $message, $files);

            return;
        }

        $this->portal->create($user, [
            'subject' => 'Question about order '.$order->order_number,
            'description' => $message,
            'module' => 'order',
            'related_type' => self::RELATED_TYPE,
            'order_ref' => $order->order_number,
        ], $files);
    }

    /** Staff write to the customer: a public reply on the open ticket, or a ticket they start. */
    public function staffMessage(User $user, EcommerceOrder $order, string $message, bool $internal = false, array $files = []): void
    {
        $ticket = $this->tickets($order)->first(fn (SupportTicket $ticket) => $ticket->status !== 'closed');

        DB::transaction(function () use ($user, $order, $message, $internal, $files, &$ticket): void {
            $ticket ??= $this->tickets->create([
                'subject' => 'About order '.$order->order_number,
                'description' => 'Conversation started by our team from the order.',
                'module' => 'order',
                'related_type' => self::RELATED_TYPE,
                'order_ref' => $order->order_number,
                'source' => self::STAFF_SOURCE,
                'customer_id' => $order->customer_id ?? Customer::query()->where('email', $order->customer_email)->value('id'),
                'customer_name' => $order->customer_name,
                'customer_email' => $order->customer_email,
                'customer_phone' => $order->customer_phone,
                'assignee_ids' => [$user->id],
            ], $user);

            $this->tickets->addReply($ticket, ['message' => $message, 'is_internal' => $internal], $user, $files);
        });
    }

    /**
     * Ids of the given orders whose customer is waiting for our answer: an open ticket whose last public message is
     * the customer's (internal notes don't count as an answer). One query for a whole page of orders.
     *
     * @param  Collection<int, EcommerceOrder>  $orders
     * @return list<int>
     */
    public function waitingForReply(Collection $orders): array
    {
        $refs = $orders->pluck('order_number')->filter()->unique()->values();
        if ($refs->isEmpty()) {
            return [];
        }

        $waiting = SupportTicket::query()
            ->where('related_type', self::RELATED_TYPE)
            ->whereIn('order_ref', $refs)
            ->where('status', '!=', 'closed')
            ->select(['id', 'order_ref', 'source'])
            ->addSelect(['last_author' => SupportTicketReply::query()
                ->select('author_type')
                ->whereColumn('ticket_id', 'support_tickets.id')
                ->where('is_internal', false)
                ->latest('id')
                ->limit(1)])
            ->get()
            // No public reply yet: the ticket's own message is the customer's, unless our team started it.
            ->filter(fn (SupportTicket $ticket) => ($ticket->last_author ?? ($ticket->source === self::STAFF_SOURCE ? 'staff' : 'customer')) === 'customer')
            ->pluck('order_ref')
            ->flip();

        return $orders->filter(fn (EcommerceOrder $order) => $waiting->has($order->order_number))->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
    }

    /** @return Collection<int, SupportTicket> the order's tickets, newest first */
    public function tickets(EcommerceOrder $order): Collection
    {
        return SupportTicket::query()
            ->where('related_type', self::RELATED_TYPE)
            ->where('order_ref', $order->order_number)
            ->latest('id')
            ->get();
    }

    private function thread(EcommerceOrder $order, bool $staff): array
    {
        $tickets = $this->tickets($order)->load([
            'ticketAttachments',
            $staff ? 'replies' : 'publicReplies' => fn ($query) => $query->with('attachments'),
        ]);
        $messages = collect();

        // Oldest ticket first, so messages from the same second keep their order through the (stable) sort.
        foreach ($tickets->reverse() as $ticket) {
            if ($ticket->source !== self::STAFF_SOURCE) {
                $messages->push([
                    'id' => 't'.$ticket->id,
                    'from' => 'customer',
                    'author' => $ticket->customer_name,
                    'body' => $ticket->description,
                    'internal' => false,
                    'at' => $ticket->created_at?->toIso8601String(),
                    'ticket_id' => $ticket->id,
                    'attachments' => $ticket->ticketAttachments->map(fn (SupportTicketAttachment $file) => $this->file($ticket, $file))->values()->all(),
                ]);
            }

            foreach ($staff ? $ticket->replies : $ticket->publicReplies as $reply) {
                /** @var SupportTicketReply $reply */
                $messages->push([
                    'id' => 'r'.$reply->id,
                    'from' => $reply->author_type === 'customer' ? 'customer' : 'staff',
                    'author' => $reply->author_type === 'customer' ? $reply->author_name : ($staff ? $reply->author_name : 'Our team'),
                    'body' => $reply->message,
                    'internal' => (bool) $reply->is_internal,
                    'at' => $reply->created_at?->toIso8601String(),
                    'ticket_id' => $ticket->id,
                    'attachments' => $reply->attachments->map(fn (SupportTicketAttachment $file) => $this->file($ticket, $file))->values()->all(),
                ]);
            }
        }

        $open = $tickets->first(fn (SupportTicket $ticket) => $ticket->status !== 'closed');
        $messages = $messages->sortBy('at')->values();
        $lastPublic = $messages->last(fn (array $message) => ! $message['internal']);

        return [
            'messages' => $messages->all(),
            'waiting_for_reply' => $staff ? ($open !== null && ($lastPublic['from'] ?? null) === 'customer') : null,
            'ticket' => $open ? ['id' => $open->id, 'number' => $open->ticket_number, 'status' => $open->status] : null,
            'tickets' => $staff ? $tickets->map(fn (SupportTicket $ticket) => ['id' => $ticket->id, 'number' => $ticket->ticket_number, 'status' => $ticket->status])->values()->all() : null,
        ];
    }

    private function file(SupportTicket $ticket, SupportTicketAttachment $file): array
    {
        return ['id' => $file->id, 'ticket_id' => $ticket->id, 'name' => $file->file_name, 'size' => (int) $file->file_size];
    }
}
