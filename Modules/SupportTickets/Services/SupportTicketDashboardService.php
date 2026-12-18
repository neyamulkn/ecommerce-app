<?php

namespace Modules\SupportTickets\Services;

use App\Contracts\DashboardSummaryProvider;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Modules\SupportTickets\Models\SupportTicket;

class SupportTicketDashboardService implements DashboardSummaryProvider
{
    public function dashboardSummary(User $user): array
    {
        $row = SupportTicket::query()
            ->visibleTo($user)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as open")
            ->selectRaw("SUM(CASE WHEN priority = 'urgent' AND status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as urgent")
            ->selectRaw("SUM(CASE WHEN assigned_to IS NULL AND status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as unassigned")
            ->first();

        return [
            'primary' => ['label' => 'Open tickets', 'value' => (int) $row->open],
            'metrics' => [
                ['label' => 'Urgent', 'value' => (int) $row->urgent, 'attention' => (int) $row->urgent > 0],
                ['label' => 'Unassigned', 'value' => (int) $row->unassigned, 'attention' => (int) $row->unassigned > 0],
                ['label' => 'Total', 'value' => (int) $row->total],
            ],
        ];
    }

    public function snapshot($user): array
    {
        $base = SupportTicket::query()->visibleTo($user);
        $counts = (clone $base)
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open")
            ->selectRaw("SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress")
            ->selectRaw("SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending")
            ->selectRaw("SUM(CASE WHEN status = 'awaiting_response' THEN 1 ELSE 0 END) as awaiting_response")
            ->selectRaw("SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved")
            ->selectRaw("SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed")
            ->selectRaw("SUM(CASE WHEN priority = 'urgent' AND status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as urgent")
            ->first();

        return [
            'total' => (int) ($counts->total ?? 0),
            'open' => (int) ($counts->open ?? 0),
            'in_progress' => (int) ($counts->in_progress ?? 0),
            'pending' => (int) ($counts->pending ?? 0),
            'awaiting_response' => (int) ($counts->awaiting_response ?? 0),
            'resolved' => (int) ($counts->resolved ?? 0),
            'closed' => (int) ($counts->closed ?? 0),
            'urgent' => (int) ($counts->urgent ?? 0),
            'assigned_to_me' => (clone $base)
                ->whereHas('assignees', fn ($query) => $query->whereKey($user->id))
                ->whereNotIn('status', ['resolved', 'closed'])
                ->count(),
            'unassigned' => (clone $base)
                ->whereDoesntHave('assignees')
                ->whereNotIn('status', ['resolved', 'closed'])
                ->count(),
            'by_priority' => (clone $base)->whereNotIn('status', ['resolved', 'closed'])
                ->select('priority', DB::raw('count(*) as count'))
                ->groupBy('priority')
                ->pluck('count', 'priority'),
            'by_module' => (clone $base)->whereNotIn('status', ['resolved', 'closed'])
                ->select('module', DB::raw('count(*) as count'))
                ->groupBy('module')
                ->pluck('count', 'module'),
            'recent' => SupportTicket::query()->visibleTo($user)->with('category', 'assignee', 'assignees')
                ->latest()
                ->limit(5)
                ->get(),
        ];
    }
}
