<?php

namespace Modules\SupportTickets\Services;

use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Support\Facades\Log;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\SupportTickets\Models\SupportTicket;
use Throwable;

class SupportTicketNotificationService
{
    private ?array $eligibleStaffIdsCache = null;

    public function __construct(
        private readonly NotificationService $notifications,
        private readonly SupportTicketSettingsService $settings,
        private readonly SupportTicketAssignmentService $assignment,
    ) {}

    public function ticketCreated(SupportTicket $ticket, ?int $createdBy = null): void
    {
        if (! $this->enabled('new_ticket')) {
            return;
        }

        $recipients = $this->assignedStaffIds($ticket);
        if ($recipients === []) {
            $recipients = $this->eligibleStaffIds();
        }

        $this->notifyStaff(
            ticket: $ticket,
            recipients: $recipients,
            type: 'support_ticket_created',
            title: "New ticket {$ticket->ticket_number}",
            message: $ticket->subject,
            createdBy: $createdBy,
            idempotencyKey: "support-ticket:{$ticket->id}:created",
        );
    }

    public function assigned(SupportTicket $ticket, array $assignedTo, ?int $createdBy = null): void
    {
        if ($assignedTo === [] || ! $this->enabled('assigned')) {
            return;
        }

        $this->notifyStaff(
            ticket: $ticket,
            recipients: $assignedTo,
            type: 'support_ticket_assigned',
            title: "Ticket {$ticket->ticket_number} assigned to you",
            message: $ticket->subject,
            createdBy: $createdBy,
            idempotencyKey: "support-ticket:{$ticket->id}:assigned:".implode('-', $assignedTo).":{$ticket->updated_at?->timestamp}",
        );
    }

    public function staffReplyAdded(SupportTicket $ticket, string $message, bool $internal, ?int $createdBy = null): void
    {
        if ($internal) {
            return;
        }

        $this->notifyCustomerInPortal($ticket, $message, $createdBy);

        if (! $this->enabled('customer_email') || blank($ticket->customer_email)) {
            return;
        }

        $this->notifyCustomerByEmail(
            ticket: $ticket,
            type: 'support_ticket_reply',
            title: "Reply to ticket {$ticket->ticket_number}",
            message: str($message)->limit(500)->toString(),
            createdBy: $createdBy,
            idempotencyKey: "support-ticket:{$ticket->id}:reply:".sha1($message.'|'.now()->format('Y-m-d H:i:s.u')),
        );
    }

    public function customerReplyAdded(SupportTicket $ticket, string $message, ?int $createdBy = null): void
    {
        if (! $this->enabled('reply')) {
            return;
        }

        $recipients = $this->assignedStaffIds($ticket);
        if ($recipients === []) {
            $recipients = $this->eligibleStaffIds();
        }

        $this->notifyStaff(
            ticket: $ticket,
            recipients: $recipients,
            type: 'support_ticket_customer_reply',
            title: "Customer replied to {$ticket->ticket_number}",
            message: str($message)->limit(300)->toString(),
            createdBy: $createdBy,
            idempotencyKey: "support-ticket:{$ticket->id}:customer-reply:".sha1($message.'|'.now()->format('Y-m-d H:i:s.u')),
        );
    }

    public function statusChanged(SupportTicket $ticket, string $status, ?int $createdBy = null): bool
    {
        if (! $this->enabled('status_change') || blank($ticket->customer_email)) {
            return true;
        }

        $label = str($status)->replace('_', ' ')->headline()->toString();

        return $this->notifyCustomerByEmail(
            ticket: $ticket,
            type: 'support_ticket_status_changed',
            title: "Ticket {$ticket->ticket_number} status updated",
            message: "Your ticket status is now {$label}.",
            createdBy: $createdBy,
            idempotencyKey: "support-ticket:{$ticket->id}:status:{$status}:{$ticket->updated_at?->timestamp}",
        );
    }

    public function slaBreached(SupportTicket $ticket, string $kind): bool
    {
        if (! $this->enabled('overdue')) {
            return true;
        }

        $recipients = collect($this->assignedStaffIds($ticket))
            ->merge($this->eligibleStaffIds())
            ->filter()
            ->map(fn (mixed $id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
        $label = $kind === 'first_response' ? 'first-response' : 'resolution';

        return $this->notifyStaff(
            ticket: $ticket,
            recipients: $recipients,
            type: "support_ticket_{$kind}_sla_breached",
            title: "SLA breached: {$ticket->ticket_number}",
            message: "The {$label} SLA was breached for {$ticket->subject}.",
            idempotencyKey: "support-ticket:{$ticket->id}:{$kind}-sla-breached",
            priority: 3,
        );
    }

    private function notifyStaff(
        SupportTicket $ticket,
        array $recipients,
        string $type,
        string $title,
        string $message,
        ?int $createdBy = null,
        ?string $idempotencyKey = null,
        int $priority = 1,
    ): bool {
        if ($recipients === []) {
            return true;
        }

        return $this->safely(fn () => $this->notifications->send(
            type: $type,
            title: $title,
            message: $message,
            recipientIds: $recipients,
            notifiable: $ticket,
            data: ['route' => "/admin/support-tickets/tickets/{$ticket->id}"],
            createdBy: $createdBy,
            priority: $priority,
            panel: 'admin',
            channels: ['database'],
            idempotencyKey: $idempotencyKey,
        ), $ticket, $type);
    }

    private function notifyCustomerByEmail(
        SupportTicket $ticket,
        string $type,
        string $title,
        string $message,
        ?int $createdBy,
        string $idempotencyKey,
    ): bool {
        $recipientId = $ticket->customer?->portal_user_id;

        return $this->safely(fn () => $this->notifications->send(
            type: $type,
            title: $title,
            message: $message,
            recipientIds: $recipientId ? [(int) $recipientId] : null,
            notifiable: $ticket,
            data: [
                'email_to' => $ticket->customer_email,
                'email_subject' => $title,
                'email_template_key' => 'core.notification',
                'ticket_number' => $ticket->ticket_number,
            ],
            createdBy: $createdBy,
            panel: $recipientId ? 'customer' : null,
            channels: ['email'],
            idempotencyKey: $idempotencyKey,
        ), $ticket, $type);
    }

    /** Opening the conversation counts as reading its notifications (the bell's count drops). */
    public function customerViewed(User $user, iterable $tickets): void
    {
        foreach ($tickets as $ticket) {
            $this->notifications->markReadFor((int) $user->id, $ticket);
        }
    }

    /**
     * Our public reply in the customer's notification bell, whatever the email settings say, linking to the order
     * page for an order conversation and to the ticket otherwise. Customers without a portal account get email only.
     */
    private function notifyCustomerInPortal(SupportTicket $ticket, string $message, ?int $createdBy): void
    {
        $recipientId = $ticket->customer?->portal_user_id;
        if (! $recipientId) {
            return;
        }

        $order = $ticket->related_type === OrderConversationService::RELATED_TYPE && filled($ticket->order_ref)
            ? EcommerceOrder::query()->where('order_number', $ticket->order_ref)->first(['id', 'order_number'])
            : null;
        $route = $order ? "/account/orders/{$order->id}" : "/account/support-tickets/{$ticket->id}";

        $this->safely(fn () => $this->notifications->send(
            type: 'support_ticket_message',
            title: $order ? "New message about order {$order->order_number}" : "New reply on ticket {$ticket->ticket_number}",
            message: str($message)->squish()->limit(160)->toString(),
            recipientIds: [(int) $recipientId],
            notifiable: $ticket,
            data: ['route' => $route],
            createdBy: $createdBy,
            panel: 'customer',
            channels: ['database'],
            idempotencyKey: "support-ticket:{$ticket->id}:portal-reply:".sha1($message.'|'.now()->format('Y-m-d H:i:s.u')),
        ), $ticket, 'support_ticket_message');
    }

    private function assignedStaffIds(SupportTicket $ticket): array
    {
        if (! $ticket->relationLoaded('assignees')) {
            $ticket->load('assignees:id');
        }

        return $ticket->assignees
            ->pluck('id')
            ->push($ticket->assigned_to)
            ->filter()
            ->map(fn (mixed $id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    private function eligibleStaffIds(): array
    {
        if ($this->eligibleStaffIdsCache !== null) {
            return $this->eligibleStaffIdsCache;
        }

        $configured = collect($this->settings->value('automation.eligible_staff_ids', []))
            ->map(fn (mixed $id): int => (int) $id)
            ->filter()
            ->values()
            ->all();

        if ($configured !== []) {
            return $this->eligibleStaffIdsCache = $configured;
        }

        return $this->eligibleStaffIdsCache = collect($this->assignment->eligibleStaffOptions())
            ->pluck('id')
            ->map(fn (mixed $id): int => (int) $id)
            ->values()
            ->all();
    }

    private function enabled(string $key): bool
    {
        return (bool) $this->settings->value("notifications.{$key}", false);
    }

    private function safely(callable $callback, SupportTicket $ticket, string $type): bool
    {
        try {
            $callback();

            return true;
        } catch (Throwable $exception) {
            Log::warning('Support ticket notification could not be created.', [
                'ticket_id' => $ticket->id,
                'type' => $type,
                'error' => $exception->getMessage(),
            ]);

            return false;
        }
    }
}
