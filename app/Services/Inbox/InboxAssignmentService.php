<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\InboxAssignableProvider;
use App\Models\InboxItem;
use App\Models\InboxItemSource;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class InboxAssignmentService
{
    public function __construct(private readonly InboxProviderRegistry $providers) {}

    /** @param array<int, int> $userIds */
    public function assign(InboxItem $item, InboxItemSource $source, array $userIds, User $actor): InboxItem
    {
        abort_unless($source->inbox_item_id === $item->id, 404);
        $provider = $this->providers->get($source->provider_key);
        $canAssign = $provider instanceof InboxAssignableProvider
            ? $provider->canAssign($item, $source, $actor)
            : $actor->isSuperAdmin() || $actor->hasPermission($provider->permission());
        abort_unless($canAssign, 403, 'You cannot assign staff to this Inbox item.');

        $userIds = collect($userIds)->map(fn ($id): int => (int) $id)->unique()->values()->all();

        return DB::transaction(function () use ($provider, $item, $source, $userIds, $actor): InboxItem {
            if ($provider instanceof InboxAssignableProvider) {
                $provider->assign($item, $source, $userIds, $actor);
                $item->refresh();
            }

            $item->update(['assigned_to' => $userIds[0] ?? null]);
            $item->assignees()->syncWithPivotValues($userIds, ['assigned_by' => $actor->id]);

            return $item->fresh(['contact', 'assignee:id,name,photo', 'assignees:id,name,photo', 'sources']);
        });
    }
}
