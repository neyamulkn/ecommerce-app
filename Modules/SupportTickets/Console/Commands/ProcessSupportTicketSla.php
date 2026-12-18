<?php

namespace Modules\SupportTickets\Console\Commands;

use App\Models\ActivityTimeline;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Services\SupportTicketActivityService;
use Modules\SupportTickets\Services\SupportTicketNotificationService;

class ProcessSupportTicketSla extends Command
{
    protected $signature = 'support-tickets:process-sla';

    protected $description = 'Detect support ticket SLA breaches and notify the responsible staff';

    public function handle(
        SupportTicketActivityService $activities,
        SupportTicketNotificationService $notifications,
    ): int {
        $processed = 0;
        $failed = 0;

        SupportTicket::query()
            ->whereNotIn('status', ['resolved', 'closed'])
            ->where(function ($query): void {
                $query->where(function ($query): void {
                    $query->whereNull('first_response_at')
                        ->whereNull('first_response_breached_at')
                        ->whereNotNull('first_response_due_at')
                        ->where('first_response_due_at', '<=', now());
                })->orWhere(function ($query): void {
                    $query->whereNull('resolution_breached_at')
                        ->whereNotNull('due_at')
                        ->where('due_at', '<=', now());
                });
            })
            ->chunkById(100, function ($candidates) use (&$processed, &$failed, $activities, $notifications): void {
                $claimed = [];

                foreach ($candidates as $candidate) {
                    $breach = DB::transaction(function () use ($candidate): ?array {
                        $ticket = SupportTicket::query()->lockForUpdate()->find($candidate->id);
                        if (! $ticket || in_array($ticket->status, ['resolved', 'closed'], true)) {
                            return null;
                        }

                        $kinds = [];
                        if (! $ticket->first_response_at && ! $ticket->first_response_breached_at && $ticket->first_response_due_at?->isPast()) {
                            $ticket->first_response_breached_at = now();
                            $kinds[] = 'first_response';
                        }
                        if (! $ticket->resolution_breached_at && $ticket->due_at?->isPast()) {
                            $ticket->resolution_breached_at = now();
                            $kinds[] = 'resolution';
                        }

                        if ($kinds === []) {
                            return null;
                        }

                        $ticket->save();

                        return ['ticket' => $ticket, 'kinds' => $kinds];
                    });

                    if ($breach !== null) {
                        $claimed[$candidate->id] = $breach;
                    }
                }

                if ($claimed === []) {
                    return;
                }

                $hydrated = SupportTicket::query()
                    ->with('assignees:id')
                    ->whereKey(array_keys($claimed))
                    ->get()
                    ->keyBy('id');

                foreach ($claimed as $ticketId => $breach) {
                    $ticket = $hydrated->get($ticketId) ?? $breach['ticket'];

                    foreach ($breach['kinds'] as $kind) {
                        if (! $notifications->slaBreached($ticket, $kind)) {
                            $this->releaseClaim($breach['ticket'], $kind);
                            $failed++;

                            continue;
                        }

                        $label = $kind === 'first_response' ? 'First-response' : 'Resolution';
                        $activities->record(
                            ticket: $ticket,
                            type: "{$kind}_sla_breached",
                            title: "{$label} SLA breached",
                            description: "{$label} deadline passed without completion.",
                            data: ['deadline' => ($kind === 'first_response' ? $ticket->first_response_due_at : $ticket->due_at)?->toISOString()],
                            severity: ActivityTimeline::SEVERITY_CRITICAL,
                        );
                        $processed++;
                    }
                }
            });

        $this->info("Processed {$processed} support ticket SLA breach(es).");
        if ($failed > 0) {
            $this->error("{$failed} SLA notification(s) failed and were released for retry.");
        }

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }

    private function releaseClaim(SupportTicket $ticket, string $kind): void
    {
        $column = $kind === 'first_response'
            ? 'first_response_breached_at'
            : 'resolution_breached_at';
        $claimedAt = $ticket->getAttribute($column);

        SupportTicket::query()
            ->whereKey($ticket->id)
            ->where($column, $claimedAt)
            ->update([$column => null]);
    }
}
