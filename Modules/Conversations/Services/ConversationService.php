<?php

namespace Modules\Conversations\Services;

use App\Models\InstalledPackage;
use App\Models\User;
use App\Support\TimezoneDateTime;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Events\ConversationUpdated;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationAutomation;

class ConversationService
{
    public function __construct(
        private readonly AssignmentService $assignments,
        private readonly OperationalNotificationService $notifications,
        private readonly ChannelManager $channels,
        private readonly ConversationInboxBridge $inbox,
    ) {}

    public function list(array $filters = [], ?int $forUserId = null, bool $canViewAll = false): LengthAwarePaginator
    {
        return $this->query($filters, $forUserId, $canViewAll, true)
            ->orderByDesc('last_message_at')
            ->paginate(min(100, max(10, (int) ($filters['per_page'] ?? 20))));
    }

    public function counts(array $filters = [], ?int $forUserId = null, bool $canViewAll = false): array
    {
        $query = $this->query(
            Arr::except($filters, ['status', 'assigned', 'unread', 'page', 'per_page']),
            $forUserId,
            $canViewAll
        );

        $counts = $query
            ->selectRaw("SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_count")
            ->selectRaw("SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count")
            ->selectRaw("SUM(CASE WHEN status IN ('open', 'pending') AND unread_count > 0 THEN 1 ELSE 0 END) as unread_count")
            ->selectRaw("SUM(CASE WHEN status = 'open' AND assigned_to IS NULL AND assigned_team_id IS NULL THEN 1 ELSE 0 END) as unassigned_count")
            ->first();

        return [
            'open' => (int) ($counts->open_count ?? 0),
            'pending' => (int) ($counts->pending_count ?? 0),
            'unread' => (int) ($counts->unread_count ?? 0),
            'unassigned' => $canViewAll ? (int) ($counts->unassigned_count ?? 0) : 0,
        ];
    }

    public function responseSlaMinutes(): int
    {
        return Cache::remember('conversations.response_sla_minutes', 60, fn (): int => (int) (ConversationAutomation::query()
            ->where('trigger', 'staff_response_overdue')
            ->where('is_active', true)
            ->get(['conditions'])
            ->pluck('conditions')
            ->map(fn (?array $conditions): int => (int) ($conditions['minutes'] ?? 0))
            ->filter(fn (int $minutes): bool => $minutes > 0)
            ->min() ?: 10));
    }

    public function bulkAction(array $conversationIds, string $action, mixed $value, int $actorId): int
    {
        return DB::transaction(function () use ($conversationIds, $action, $value, $actorId): int {
            $conversations = Conversation::query()->whereKey($conversationIds)->lockForUpdate()->get();

            foreach ($conversations as $conversation) {
                match ($action) {
                    'assign_staff' => $this->assign($conversation, (int) $value, null, $actorId),
                    'assign_team' => $this->assign($conversation, null, (int) $value, $actorId),
                    'add_label' => $this->updateAndBroadcast($conversation, [
                        'labels' => collect($conversation->labels ?? [])->push((string) $value)->filter()->unique()->values()->all(),
                    ], 'labels_updated'),
                    'priority' => $this->updateAndBroadcast($conversation, ['priority' => (string) $value], 'priority_updated'),
                    'close' => $this->updateStatus($conversation, 'closed'),
                };
            }

            return $conversations->count();
        });
    }

    private function updateAndBroadcast(Conversation $conversation, array $attributes, string $reason): Conversation
    {
        $conversation->update($attributes);
        if (($attributes['priority'] ?? null) === 'urgent') {
            $this->notifications->highPriority($conversation->refresh()->loadMissing(['contact', 'assignedTeam']));
        }
        event(new ConversationUpdated($conversation->refresh(), $reason));

        return $conversation;
    }

    private function query(array $filters, ?int $forUserId, bool $canViewAll, bool $withRelations = false): Builder
    {
        $query = Conversation::query();

        if ($withRelations) {
            $query->with([
                'contact',
                'account',
                'assignee',
                'assignedTeam',
                'latestMessage',
                // No column list here: ofMany() self-joins a subquery that also
                // carries conversation_id, so an unqualified select is ambiguous.
                'latestInboundMessage',
                'latestStaffMessage',
            ]);
        }

        if (! $canViewAll) {
            if (! $forUserId) {
                $query->whereRaw('1 = 0');
            } else {
                $query->where(function ($scope) use ($forUserId): void {
                    $scope->where('assigned_to', $forUserId)
                        ->orWhereHas('assignedTeam.members', fn ($members) => $members->where('users.id', $forUserId));
                });
            }
        }

        $query->forChannel($filters['channel'] ?? null);

        $status = $filters['status'] ?? null;

        if ($status === 'open' || $status === 'pending') {
            $query->where('status', $status);
        } elseif ($status && $status !== 'all') {
            $query->where('status', $status);
        }

        $assigned = $filters['assigned'] ?? null;

        if ($assigned === 'me' && $forUserId) {
            $query->assignedTo($forUserId);
        } elseif ($assigned === 'unassigned') {
            $query->unassigned();
        } elseif (is_numeric($assigned)) {
            $query->assignedTo((int) $assigned);
        }

        if (($filters['team_scope'] ?? null) === 'mine' && $forUserId) {
            $query->whereHas('assignedTeam.members', fn ($memberQuery) => $memberQuery->where('users.id', $forUserId));
        }

        if (! empty($filters['account_id'])) {
            $query->forAccount((int) $filters['account_id']);
        }

        if (! empty($filters['team_id'])) {
            $query->where('assigned_team_id', (int) $filters['team_id']);
        }
        if (! empty($filters['priority'])) {
            $query->where('priority', $filters['priority']);
        }
        if (! empty($filters['unread'])) {
            $query->where('unread_count', '>', 0);
        }
        if (! empty($filters['label'])) {
            $query->whereJsonContains('labels', $filters['label']);
        }
        if (! empty($filters['linked'])) {
            $filters['linked'] === 'lead'
                ? $query->whereHas('contact', fn ($q) => $q->whereNotNull('crm_lead_id'))
                : $query->whereHas('contact', fn ($q) => $q->whereNull('crm_lead_id'));
        }
        if (! empty($filters['message_status'])) {
            $query->whereHas('messages', fn ($q) => $q->where('status', $filters['message_status']));
        }
        if (! empty($filters['date_from'])) {
            $query->where('last_message_at', '>=', TimezoneDateTime::startOfDay($filters['date_from']));
        }
        if (! empty($filters['date_to'])) {
            $query->where('last_message_at', '<=', TimezoneDateTime::endOfDay($filters['date_to']));
        }

        if (! empty($filters['search'])) {
            $term = $filters['search'];
            $query->whereHas('contact', function ($q) use ($term): void {
                $q->where('name', 'like', "%{$term}%")
                    ->orWhere('display_name', 'like', "%{$term}%")
                    ->orWhere('phone', 'like', "%{$term}%");
            });
        }

        return $query;
    }

    public function canAccess(Conversation $conversation, User $user): bool
    {
        if ($user->hasPermission('conversations-inbox-view-all')) {
            return true;
        }

        if ((int) $conversation->assigned_to === (int) $user->id) {
            return true;
        }

        return $conversation->assigned_team_id !== null
            && $conversation->assignedTeam()->whereHas('members', fn ($members) => $members->where('users.id', $user->id))->exists();
    }

    public function findOrOpenForContact(
        ChannelContact $contact,
        ChannelAccount $account,
        bool $create = true,
        bool $reopenClosed = true,
    ): ?Conversation {
        $conversation = Conversation::query()
            ->where('account_id', $account->id)
            ->where('contact_id', $contact->id)
            ->whereNotIn('status', ['closed'])
            ->latest('last_message_at')
            ->first();

        if ($conversation) {
            return $conversation;
        }

        if ($reopenClosed) {
            $closed = Conversation::query()
                ->where('account_id', $account->id)
                ->where('contact_id', $contact->id)
                ->where('status', 'closed')
                ->latest('last_message_at')
                ->first();

            if ($closed) {
                $closed->update(['status' => 'open']);

                return $closed->refresh();
            }
        }

        if (! $create) {
            return null;
        }

        return Conversation::create([
            'account_id' => $account->id,
            'channel' => $account->channel,
            'contact_id' => $contact->id,
            'status' => 'open',
        ]);
    }

    public function assign(Conversation $conversation, ?int $userId, ?int $teamId, int $assignedByUserId): Conversation
    {
        $assigned = $this->assignments->assign($conversation, $userId, $teamId, $assignedByUserId, 'manual');
        $this->inbox->syncConversation($assigned);

        return $assigned;
    }

    public function claim(Conversation $conversation, int $userId): Conversation
    {
        $assigned = $this->assignments->assign(
            $conversation,
            $userId,
            $conversation->assigned_team_id,
            $userId,
            'claim'
        );
        $this->inbox->syncConversation($assigned);

        return $assigned;
    }

    public function updateStatus(Conversation $conversation, string $status): Conversation
    {
        $conversation->update(['status' => $status]);

        $fresh = $conversation->refresh();
        $this->inbox->syncConversation($fresh);
        event(new ConversationUpdated($fresh, 'status_changed'));

        return $fresh;
    }

    public function markRead(Conversation $conversation): void
    {
        if ($conversation->unread_count > 0) {
            $conversation->update(['unread_count' => 0]);
            $this->inbox->syncConversation($conversation->refresh());
        }

        $this->sendReadReceipt($conversation);
    }

    /**
     * Tell the channel an agent has seen the thread, so the customer gets the
     * same read indicator they would in the native app. Best effort only.
     */
    private function sendReadReceipt(Conversation $conversation): void
    {
        $settings = InstalledPackage::query()->where('slug', 'conversations')->value('settings') ?? [];

        if (! (bool) data_get($settings, 'inbox.send_read_receipts', true)) {
            return;
        }

        $conversation->loadMissing(['account', 'contact']);
        $account = $conversation->account;
        $contact = $conversation->contact;

        if (! $account || ! $contact || ! $account->channelEnum()->supportsSenderActions()) {
            return;
        }

        $this->channels->forAccount($account)->markSeen($account, $conversation, $contact);
    }

    public function recomputeWindow(Conversation $conversation, Carbon $inboundAt): void
    {
        $conversation->update([
            'is_within_24h_window' => true,
            'window_expires_at' => $inboundAt->copy()->addHours(
                $conversation->channelEnum()->freeformWindowHours()
            ),
        ]);
    }
}
