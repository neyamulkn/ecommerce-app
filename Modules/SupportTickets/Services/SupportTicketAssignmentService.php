<?php

namespace Modules\SupportTickets\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

class SupportTicketAssignmentService
{
    private const REQUIRED_PERMISSION = 'support-tickets-list';

    public function __construct(private readonly SupportTicketSettingsService $settings) {}

    public function autoAssign(): ?int
    {
        if (! $this->settings->value('automation.auto_assignment_enabled', false)) {
            return null;
        }

        $staffIds = collect($this->settings->value('automation.eligible_staff_ids', []))
            ->map(fn (mixed $id): int => (int) $id)
            ->filter()
            ->unique()
            ->values()
            ->all();

        if ($staffIds === []) {
            return null;
        }

        return $this->eligibleStaffQuery()
            ->whereKey($staffIds)
            ->leftJoin('inbox_item_assignees', 'users.id', '=', 'inbox_item_assignees.user_id')
            ->leftJoin('support_tickets', function ($join): void {
                $join->on('inbox_item_assignees.inbox_item_id', '=', 'support_tickets.inbox_item_id')
                    ->whereNull('support_tickets.deleted_at')
                    ->whereNotIn('support_tickets.status', ['resolved', 'closed']);
            })
            ->select('users.id')
            ->selectRaw('COUNT(support_tickets.id) as open_tickets')
            ->selectRaw('MAX(support_tickets.created_at) as last_assigned_at')
            ->groupBy('users.id')
            ->orderBy('open_tickets')
            ->orderByRaw('MAX(support_tickets.created_at) IS NULL DESC')
            ->orderBy('last_assigned_at')
            ->orderBy('users.id')
            ->value('users.id');
    }

    public function eligibleStaffOptions(): array
    {
        return $this->eligibleStaffQuery()
            ->orderBy('users.name')
            ->get(['users.id', 'users.name', 'users.email'])
            ->map(fn (User $user): array => [
                'id' => (int) $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ])
            ->all();
    }

    public function validateEligibleStaffIds(array $staffIds, bool $required): array
    {
        $staffIds = collect($staffIds)->map(fn (mixed $id): int => (int) $id)->filter()->unique()->values()->all();
        $validIds = $this->eligibleStaffQuery()->whereKey($staffIds)->pluck('users.id')->map(fn ($id): int => (int) $id)->all();
        $validLookup = array_flip($validIds);
        $normalized = array_values(array_filter($staffIds, fn (int $id): bool => isset($validLookup[$id])));

        if (count($normalized) !== count($staffIds) || ($required && $normalized === [])) {
            throw ValidationException::withMessages([
                'settings.automation.eligible_staff_ids' => 'Choose at least one active staff member with Support Tickets access.',
            ]);
        }

        return $normalized;
    }

    private function eligibleStaffQuery(): Builder
    {
        return User::query()
            ->where('users.user_type', 'admin')
            ->where('users.status', 'active')
            ->whereDoesntHave('roles', fn (Builder $query): Builder => $query->where('roles.slug', 'super-admin'))
            ->whereHas('roles', function (Builder $query): void {
                $query->where('roles.is_active', true)
                    ->whereHas('permissions', fn (Builder $permissionQuery): Builder => $permissionQuery
                        ->where('permissions.permission_key', self::REQUIRED_PERMISSION)
                        ->where('permissions.status', true));
            });
    }
}
