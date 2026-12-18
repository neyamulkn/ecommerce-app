<?php

namespace Modules\Conversations\Services;

use App\Services\NotificationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Conversations\Events\ConversationUpdated;
use Modules\Conversations\Models\ConversationAssignmentHistory;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationTeam;
use Throwable;

class AssignmentService
{
    public function __construct(private readonly NotificationService $notifications)
    {
    }

    public function assign(
        Conversation $conversation,
        ?int $staffId,
        ?int $teamId,
        ?int $actorId = null,
        string $source = 'manual',
        ?string $strategy = null,
    ): Conversation {
        $previousStaffId = $conversation->assigned_to;
        $assigned = DB::transaction(function () use ($conversation, $staffId, $teamId, $actorId, $source, $strategy): Conversation {
            $locked = Conversation::query()->lockForUpdate()->findOrFail($conversation->id);

            if ($staffId && $teamId && ! $this->staffBelongsToTeam($staffId, $teamId)) {
                throw ValidationException::withMessages([
                    'assigned_to' => 'The selected staff member does not belong to this team.',
                ]);
            }

            if ((int) $locked->assigned_to === (int) $staffId && (int) $locked->assigned_team_id === (int) $teamId) {
                return $locked;
            }

            $previousStaffId = $locked->assigned_to;
            $previousTeamId = $locked->assigned_team_id;

            $locked->update([
                'assigned_to' => $staffId,
                'assigned_team_id' => $teamId,
                'assigned_by' => $actorId,
                'assigned_at' => ($staffId || $teamId) ? now() : null,
            ]);

            ConversationAssignmentHistory::create([
                'conversation_id' => $locked->id,
                'previous_team_id' => $previousTeamId,
                'previous_staff_id' => $previousStaffId,
                'assigned_team_id' => $teamId,
                'assigned_staff_id' => $staffId,
                'assigned_by' => $actorId,
                'source' => $source,
                'strategy' => $strategy,
            ]);

            return $locked->refresh();
        });

        if ($staffId && (int) $conversation->assigned_to !== $staffId) {
            $this->notifyAssignee($assigned, $staffId, $actorId);
        }
        if ($previousStaffId && (int) $previousStaffId !== (int) $staffId) {
            $this->notifyPreviousAssignee($assigned, (int) $previousStaffId, $actorId);
        }

        event(new ConversationUpdated($assigned, 'assigned'));

        return $assigned;
    }

    public function assignAutomatically(
        Conversation $conversation,
        int $teamId,
        string $strategy,
        string $source = 'system',
    ): Conversation {
        return DB::transaction(function () use ($conversation, $teamId, $strategy, $source): Conversation {
            ConversationTeam::query()->whereKey($teamId)->lockForUpdate()->first();

            if (! in_array($strategy, ['round_robin', 'least_busy'], true)) {
                return $this->assign($conversation, null, $teamId, null, $source, 'team_queue');
            }

            $staffId = $this->resolveEligibleStaff($teamId, $strategy);

            return $this->assign($conversation, $staffId, $teamId, null, $source, $strategy);
        });
    }

    public function reassignAutomatically(
        Conversation $conversation,
        string $strategy = 'least_busy',
        string $source = 'escalation',
    ): Conversation {
        if (! $conversation->assigned_team_id) {
            return $conversation;
        }

        return DB::transaction(function () use ($conversation, $strategy, $source): Conversation {
            $teamId = (int) $conversation->assigned_team_id;
            ConversationTeam::query()->whereKey($teamId)->lockForUpdate()->first();
            $staffId = $this->resolveEligibleStaff($teamId, $strategy, $conversation->assigned_to);

            if (! $staffId) {
                return $conversation;
            }

            return $this->assign($conversation, $staffId, $teamId, null, $source, $strategy);
        });
    }

    private function resolveEligibleStaff(int $teamId, string $strategy, ?int $excludeStaffId = null): ?int
    {
        $team = ConversationTeam::query()->active()->find($teamId);

        if (! $team) {
            return null;
        }

        $candidateIds = $team->members()
            ->where('users.status', 'active')
            ->wherePivot('assignment_status', 'available')
            ->when($excludeStaffId, fn ($query) => $query->where('users.id', '!=', $excludeStaffId))
            ->pluck('users.id');

        if ($candidateIds->isEmpty()) {
            return null;
        }

        $workloads = Conversation::query()
            ->whereIn('assigned_to', $candidateIds)
            ->whereIn('status', ['open', 'pending'])
            ->selectRaw('assigned_to, count(*) as active_count')
            ->groupBy('assigned_to')
            ->get()
            ->keyBy('assigned_to');

        if ($strategy === 'least_busy') {
            return (int) $candidateIds->sortBy(fn (int $id): string => sprintf(
                '%010d-%010d',
                (int) ($workloads[$id]?->active_count ?? 0),
                $id
            ))->first();
        }

        $lastAssignments = ConversationAssignmentHistory::query()
            ->whereIn('assigned_staff_id', $candidateIds)
            ->selectRaw('assigned_staff_id, max(created_at) as last_assigned_at')
            ->groupBy('assigned_staff_id')
            ->pluck('last_assigned_at', 'assigned_staff_id');

        return (int) $candidateIds->sortBy(fn (int $id): string => ($lastAssignments[$id] ?? '0000-00-00 00:00:00') . '-' . str_pad((string) $id, 10, '0', STR_PAD_LEFT))->first();
    }

    private function staffBelongsToTeam(int $staffId, int $teamId): bool
    {
        return ConversationTeam::query()->whereKey($teamId)->whereHas(
            'members',
            fn ($query) => $query->where('users.id', $staffId)
        )->exists();
    }

    private function notifyAssignee(Conversation $conversation, int $staffId, ?int $actorId): void
    {
        try {
            $conversation->loadMissing('contact:id,name,display_name,phone');
            $customer = $conversation->contact?->display_name
                ?: $conversation->contact?->name
                ?: $conversation->contact?->phone
                ?: 'a contact';

            $this->notifications->sendToUser(
                userId: $staffId,
                type: 'conversations.conversation.assigned',
                title: 'Conversation assigned',
                message: "{$customer} was assigned to you.",
                notifiable: $conversation,
                data: ['url' => '/admin/conversations/inbox', 'conversation_id' => $conversation->id],
                createdBy: $actorId,
                panel: 'admin',
            );
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    private function notifyPreviousAssignee(Conversation $conversation, int $staffId, ?int $actorId): void
    {
        try {
            $this->notifications->sendToUser(
                userId: $staffId,
                type: 'conversations.conversation.reassigned',
                title: 'Conversation reassigned',
                message: 'A conversation previously assigned to you was reassigned.',
                notifiable: $conversation,
                data: ['url' => '/admin/conversations/inbox', 'conversation_id' => $conversation->id],
                createdBy: $actorId,
                panel: 'admin',
            );
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
