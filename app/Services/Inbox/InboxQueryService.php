<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\InboxItem;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;

class InboxQueryService
{
    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly InboxProviderRegistry $providers,
    ) {}

    public function items(array $filters, User $user): CursorPaginator
    {
        $providerKeys = $this->providers->availableFor($user)->keys()->all();
        abort_if($providerKeys === [], 403, 'You do not have access to any Inbox sources.');

        $perPage = min((int) ($filters['per_page'] ?? config('inbox.pagination.items', 30)), (int) config('inbox.pagination.max', 50));
        $query = $this->withUserUnreadCount(InboxItem::query(), $user)
            ->forWorkspace($this->workspace->key())
            ->with([
                'contact:id,name,email,phone,avatar_url',
                'assignee:id,name,photo',
                'sources:id,inbox_item_id,provider_key,source_type,channel,is_primary,can_reply',
            ])
            ->whereHas('sources', fn ($sourceQuery) => $sourceQuery->whereIn('provider_key', $providerKeys));

        $this->scopeToVisibleItems($query, $providerKeys, $user);

        if (filled($filters['source'] ?? null)) {
            abort_unless(in_array($filters['source'], $providerKeys, true), 403);
            $query->whereHas('sources', fn ($sourceQuery) => $sourceQuery->where('provider_key', $filters['source']));
        }
        if (filled($filters['status'] ?? null)) {
            $query->where('status', $filters['status']);
        }
        if (($filters['assigned'] ?? null) === 'mine') {
            $query->where(function ($assigned) use ($user): void {
                $assigned->where('assigned_to', $user->id)
                    ->orWhereHas('assignees', fn ($users) => $users->whereKey($user->id));
            });
        } elseif (($filters['assigned'] ?? null) === 'unassigned') {
            $query->whereNull('assigned_to')->whereDoesntHave('assignees');
        }
        if (($filters['unread'] ?? null) === true) {
            $query->whereExists(function ($unread) use ($user): void {
                $unread->selectRaw('1')
                    ->from('inbox_messages')
                    ->whereColumn('inbox_messages.inbox_item_id', 'inbox_items.id')
                    ->where('inbox_messages.direction', 'inbound')
                    ->whereNull('inbox_messages.deleted_at')
                    ->whereRaw(
                        'inbox_messages.id > COALESCE((SELECT last_read_message_id FROM inbox_item_reads WHERE inbox_item_id = inbox_items.id AND user_id = ?), 0)',
                        [$user->id],
                    );
            });
        }
        if (filled($filters['search'] ?? null)) {
            $search = trim((string) $filters['search']);
            $query->where(function ($searchQuery) use ($search): void {
                if (mb_strlen($search) >= 3 && DB::getDriverName() === 'mysql') {
                    $searchQuery->whereFullText(['subject', 'last_message_preview'], $search);
                } else {
                    $searchQuery->where('subject', 'like', $search.'%');
                }

                $searchQuery->orWhereHas('contact', function ($contactQuery) use ($search): void {
                    $contactQuery->where('name', 'like', $search.'%')
                        ->orWhere('email', 'like', $search.'%')
                        ->orWhere('phone', 'like', $search.'%');
                });
            });
        }

        return $query
            ->orderByDesc('last_activity_at')
            ->orderByDesc('id')
            ->cursorPaginate($perPage)
            ->withQueryString();
    }

    public function find(int $id, User $user): InboxItem
    {
        $providerKeys = $this->providers->availableFor($user)->keys()->all();

        return $this->withUserUnreadCount(InboxItem::query(), $user)
            ->forWorkspace($this->workspace->key())
            ->whereHas('sources', fn ($query) => $query->whereIn('provider_key', $providerKeys))
            ->tap(fn (Builder $query) => $this->scopeToVisibleItems($query, $providerKeys, $user))
            ->with(['contact', 'assignee:id,name,photo', 'assignees:id,name,photo', 'sources'])
            ->findOrFail($id);
    }

    private function scopeToVisibleItems(Builder $query, array $providerKeys, User $user): void
    {
        if ($user->isSuperAdmin()) {
            return;
        }

        $viewAllProviderKeys = $this->providers->availableFor($user)
            ->filter(fn ($provider): bool => $provider->canViewAll($user))
            ->keys()
            ->all();

        if (count($viewAllProviderKeys) === count($providerKeys)) {
            return;
        }

        $query->where(function (Builder $query) use ($user, $viewAllProviderKeys): void {
            $query->where('assigned_to', $user->id)
                ->orWhere('created_by', $user->id)
                ->orWhereHas('assignees', fn (Builder $assignees) => $assignees->whereKey($user->id));

            if ($viewAllProviderKeys !== []) {
                $query->orWhereHas('sources', fn (Builder $sources) => $sources->whereIn('provider_key', $viewAllProviderKeys));
            }
        });
    }

    private function withUserUnreadCount(Builder $query, User $user): Builder
    {
        return $query
            ->select('inbox_items.*')
            ->selectSub(function ($unread) use ($user): void {
                $unread->from('inbox_messages')
                    ->selectRaw('COUNT(*)')
                    ->whereColumn('inbox_messages.inbox_item_id', 'inbox_items.id')
                    ->where('inbox_messages.direction', 'inbound')
                    ->whereNull('inbox_messages.deleted_at')
                    ->whereRaw(
                        'inbox_messages.id > COALESCE((SELECT last_read_message_id FROM inbox_item_reads WHERE inbox_item_id = inbox_items.id AND user_id = ?), 0)',
                        [$user->id],
                    );
            }, 'user_unread_count');
    }

    public function messages(InboxItem $item, int $perPage): CursorPaginator
    {
        $messages = $item->messages()
            ->with(['source:id,inbox_item_id,provider_key,source_type,source_id,channel', 'attachments', 'deliveries:id,inbox_message_id,status,channel,error_message'])
            ->orderByDesc('id')
            ->cursorPaginate(min($perPage, (int) config('inbox.pagination.max', 50)));

        $this->attachStaffReadReceipts($item, $messages);

        return $messages;
    }

    private function attachStaffReadReceipts(InboxItem $item, CursorPaginator $messages): void
    {
        $markers = DB::table('inbox_item_reads')
            ->where('inbox_item_id', $item->id)
            ->pluck('last_read_message_id', 'user_id');

        if ($markers->isEmpty()) {
            foreach ($messages->getCollection() as $message) {
                $message->setAttribute('staff_seen_by', []);
            }

            return;
        }

        $users = User::query()
            ->whereKey($markers->keys()->all())
            ->get(['id', 'name', 'photo'])
            ->keyBy('id');

        foreach ($messages->getCollection() as $message) {
            if ($message->direction !== 'inbound') {
                $message->setAttribute('staff_seen_by', []);

                continue;
            }

            $readers = $markers
                ->filter(fn ($lastReadMessageId): bool => (int) $lastReadMessageId >= (int) $message->id)
                ->keys()
                ->map(function ($userId) use ($users): ?array {
                    $user = $users->get((int) $userId);

                    return $user ? [
                        'id' => $user->id,
                        'name' => $user->name,
                        'avatar_url' => $user->photo_url,
                    ] : null;
                })
                ->filter()
                ->values()
                ->all();

            $message->setAttribute('staff_seen_by', $readers);
        }
    }
}
