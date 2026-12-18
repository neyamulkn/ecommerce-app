<?php

namespace Modules\SupportTickets\Services;

use App\Models\ActivityTimeline;
use App\Services\ActivityTimelineService;
use Illuminate\Support\Facades\Log;
use Modules\SupportTickets\Models\SupportTicket;
use Throwable;

class SupportTicketActivityService
{
    public function __construct(private readonly ActivityTimelineService $activities) {}

    public function record(
        SupportTicket $ticket,
        string $type,
        string $title,
        string $description,
        ?int $userId = null,
        array $data = [],
        ?array $oldValues = null,
        ?array $newValues = null,
        string $severity = ActivityTimeline::SEVERITY_INFO,
    ): void {
        try {
            $this->activities->record(
                eventKey: "support_tickets.{$type}",
                subject: $ticket,
                moduleKey: 'support_tickets',
                title: $title,
                description: $description,
                userId: $userId,
                group: 'support',
                type: $type,
                key: $ticket->ticket_number,
                data: [
                    'ticket_id' => $ticket->id,
                    'ticket_number' => $ticket->ticket_number,
                    'route' => "/admin/support-tickets/tickets/{$ticket->id}",
                    ...$data,
                ],
                oldValues: $oldValues,
                newValues: $newValues,
                severity: $severity,
            );
        } catch (Throwable $exception) {
            Log::warning('Support ticket activity could not be recorded.', [
                'ticket_id' => $ticket->id,
                'type' => $type,
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
