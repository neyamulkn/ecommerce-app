<?php

namespace Modules\SupportTickets\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketReply;
use Modules\SupportTickets\Services\SupportTicketActivityService;
use Modules\SupportTickets\Services\SupportTicketNotificationService;
use Modules\SupportTickets\Services\SupportTicketSettingsService;
use RuntimeException;
use Throwable;

class CloseResolvedSupportTickets extends Command
{
    protected $signature = 'support-tickets:auto-close';

    protected $description = 'Close resolved support tickets after the configured idle period';

    public function handle(
        SupportTicketSettingsService $settings,
        SupportTicketActivityService $activities,
        SupportTicketNotificationService $notifications,
    ): int {
        $days = max(1, (int) $settings->value('general.auto_close_days', 7));
        $cutoff = now()->subDays($days);
        $closed = 0;
        $failed = 0;

        SupportTicket::query()
            ->with('customer')
            ->where('status', 'resolved')
            ->where(fn (Builder $query): Builder => $this->resolvedBefore($query, $cutoff))
            ->chunkById(100, function ($tickets) use (&$closed, &$failed, $cutoff, $activities, $notifications): void {
                foreach ($tickets as $ticket) {
                    try {
                        $didClose = DB::transaction(function () use ($ticket, $cutoff, $activities, $notifications): bool {
                            $closedAt = now();
                            $updated = SupportTicket::query()
                                ->whereKey($ticket->id)
                                ->where('status', 'resolved')
                                ->where(fn (Builder $query): Builder => $this->resolvedBefore($query, $cutoff))
                                ->update([
                                    'status' => 'closed',
                                    'closed_at' => $closedAt,
                                    'updated_at' => $closedAt,
                                ]);

                            if (! $updated) {
                                return false;
                            }

                            SupportTicketReply::create([
                                'ticket_id' => $ticket->id,
                                'message' => 'Ticket automatically closed after the configured resolved-ticket idle period.',
                                'type' => 'status_change',
                                'is_internal' => true,
                                'author_name' => 'Support Automation',
                                'author_type' => 'system',
                            ]);

                            $ticket->forceFill([
                                'status' => 'closed',
                                'closed_at' => $closedAt,
                                'updated_at' => $closedAt,
                            ]);
                            $activities->record(
                                ticket: $ticket,
                                type: 'ticket_auto_closed',
                                title: 'Ticket automatically closed',
                                description: 'The resolved-ticket idle period elapsed.',
                                newValues: ['status' => 'closed'],
                            );

                            if (! $notifications->statusChanged($ticket, 'closed')) {
                                throw new RuntimeException('The auto-close notification could not be created.');
                            }

                            return true;
                        });

                        if ($didClose) {
                            $closed++;
                        }
                    } catch (Throwable $exception) {
                        $failed++;
                        Log::error('Support ticket could not be automatically closed.', [
                            'ticket_id' => $ticket->id,
                            'error' => $exception->getMessage(),
                        ]);
                    }
                }
            });

        $this->info("Closed {$closed} resolved support ticket(s).");
        if ($failed > 0) {
            $this->error("{$failed} ticket(s) could not be closed and will be retried.");
        }

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }

    private function resolvedBefore(Builder $query, mixed $cutoff): Builder
    {
        return $query->where(function (Builder $query) use ($cutoff): void {
            $query->where('resolved_at', '<=', $cutoff)
                ->orWhere(function (Builder $query) use ($cutoff): void {
                    $query->whereNull('resolved_at')
                        ->where('updated_at', '<=', $cutoff);
                });
        });
    }
}
