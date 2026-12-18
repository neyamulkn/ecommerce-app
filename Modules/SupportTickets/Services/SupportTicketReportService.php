<?php

namespace Modules\SupportTickets\Services;

use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Modules\SupportTickets\Models\SupportTicket;

class SupportTicketReportService
{
    public function report(array $filters, User $user): array
    {
        $from = TimezoneDateTime::startOfDay($filters['date_from'] ?? now(business_timezone())->subDays(29)->toDateString());
        $to = TimezoneDateTime::endOfDay($filters['date_to'] ?? now(business_timezone())->toDateString());
        $base = SupportTicket::query()
            ->when(
                ! $user->isSuperAdmin()
                    && ! $user->hasPermission('support-tickets-manage')
                    && ! $user->hasPermission('support-tickets-reports'),
                fn (Builder $query) => $query->visibleTo($user),
            )
            ->whereBetween('support_tickets.created_at', [$from, $to]);
        $responseSeconds = $this->durationSeconds('support_tickets.created_at', 'support_tickets.first_response_at');
        $resolutionSeconds = $this->durationSeconds('support_tickets.created_at', 'support_tickets.resolved_at');

        $summary = (clone $base)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as open")
            ->selectRaw("SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved")
            ->selectRaw("SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed")
            ->selectRaw("AVG(CASE WHEN first_response_at IS NOT NULL THEN {$responseSeconds} END) / 3600 as avg_response_hours")
            ->selectRaw("AVG(CASE WHEN resolved_at IS NOT NULL THEN {$resolutionSeconds} END) / 3600 as avg_resolution_hours")
            ->selectRaw('SUM(CASE WHEN first_response_breached_at IS NOT NULL THEN 1 ELSE 0 END) as first_response_breached')
            ->selectRaw('SUM(CASE WHEN resolution_breached_at IS NOT NULL THEN 1 ELSE 0 END) as resolution_breached')
            ->first();

        $total = (int) ($summary->total ?? 0);
        $resolved = (int) ($summary->resolved ?? 0);

        return [
            'period' => [
                'date_from' => TimezoneDateTime::forDisplay($from)->toDateString(),
                'date_to' => TimezoneDateTime::forDisplay($to)->toDateString(),
            ],
            'summary' => [
                'total' => $total,
                'open' => (int) ($summary->open ?? 0),
                'resolved' => $resolved,
                'closed' => (int) ($summary->closed ?? 0),
                'resolution_rate' => $total > 0 ? round(($resolved / $total) * 100, 1) : 0,
                'avg_response_hours' => round((float) ($summary->avg_response_hours ?? 0), 1),
                'avg_resolution_hours' => round((float) ($summary->avg_resolution_hours ?? 0), 1),
                'first_response_breached' => (int) ($summary->first_response_breached ?? 0),
                'resolution_breached' => (int) ($summary->resolution_breached ?? 0),
                'currently_overdue' => (clone $base)
                    ->whereNotIn('status', ['resolved', 'closed'])
                    ->whereNotNull('due_at')
                    ->where('due_at', '<', now())
                    ->count(),
            ],
            'by_status' => $this->groupedCounts(clone $base, 'status'),
            'by_category' => (clone $base)
                ->leftJoin('support_ticket_categories', 'support_tickets.category_id', '=', 'support_ticket_categories.id')
                ->selectRaw("COALESCE(support_ticket_categories.name, 'Uncategorised') as name, COUNT(support_tickets.id) as count")
                ->groupBy('support_ticket_categories.id', 'support_ticket_categories.name')
                ->orderByDesc('count')
                ->get()
                ->map(fn ($row): array => ['name' => $row->name, 'count' => (int) $row->count])
                ->values(),
            'staff_performance' => (clone $base)
                ->whereNotNull('support_tickets.resolved_at')
                ->whereNotNull('support_tickets.updated_by')
                ->join('users', 'support_tickets.updated_by', '=', 'users.id')
                ->where('users.user_type', 'admin')
                ->select('users.id', 'users.name')
                ->selectRaw('COUNT(support_tickets.id) as resolved')
                ->selectRaw("AVG({$resolutionSeconds}) / 3600 as avg_resolution_hours")
                ->groupBy('users.id', 'users.name')
                ->orderByDesc('resolved')
                ->orderBy('users.name')
                ->limit(50)
                ->get()
                ->map(fn ($row): array => [
                    'id' => (int) $row->id,
                    'name' => $row->name,
                    'resolved' => (int) $row->resolved,
                    'avg_resolution_hours' => round((float) ($row->avg_resolution_hours ?? 0), 1),
                ])
                ->values(),
        ];
    }

    private function groupedCounts(Builder $query, string $column): array
    {
        return $query
            ->select($column)
            ->selectRaw('COUNT(*) as count')
            ->groupBy($column)
            ->pluck('count', $column)
            ->map(fn ($count): int => (int) $count)
            ->all();
    }

    private function durationSeconds(string $startColumn, string $endColumn): string
    {
        return match (DB::connection()->getDriverName()) {
            'sqlite' => "(julianday({$endColumn}) - julianday({$startColumn})) * 86400",
            'pgsql' => "EXTRACT(EPOCH FROM ({$endColumn} - {$startColumn}))",
            default => "TIMESTAMPDIFF(SECOND, {$startColumn}, {$endColumn})",
        };
    }
}
