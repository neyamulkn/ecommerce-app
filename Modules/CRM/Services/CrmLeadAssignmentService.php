<?php

namespace Modules\CRM\Services;

use App\Models\Team;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmLeadTransfer;

class CrmLeadAssignmentService
{
    private const REQUIRED_PERMISSION = 'crm-leads';

    public function __construct(private readonly CrmSettingsService $settingsService) {}

    public function autoAssignLead(): ?int
    {
        if (! $this->settingsService->autoAssignmentEnabled()) {
            return null;
        }

        $staffIds = $this->settingsService->eligibleStaffIds();

        if ($staffIds === []) {
            return null;
        }

        return $this->eligibleStaffQuery()
            ->whereKey($staffIds)
            ->leftJoin('crm_leads', function ($join): void {
                $join->on('users.id', '=', 'crm_leads.assigned_to')
                    ->whereNull('crm_leads.converted_at')
                    ->whereNotIn('crm_leads.status', ['converted', 'won', 'lost']);
            })
            ->select('users.id')
            ->selectRaw('COUNT(crm_leads.id) as open_leads')
            ->selectRaw('MAX(crm_leads.created_at) as last_assigned_at')
            ->groupBy('users.id')
            ->orderBy('open_leads')
            ->orderByRaw('MAX(crm_leads.created_at) IS NULL DESC')
            ->orderBy('last_assigned_at')
            ->orderBy('users.id')
            ->value('users.id');
    }

    public function eligibleStaffOptions(): array
    {
        return $this->eligibleStaffQuery()
            ->orderBy('users.name')
            ->orderBy('users.id')
            ->get(['users.id', 'users.name', 'users.email'])
            ->map(fn (User $user): array => [
                'id' => (int) $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ])
            ->all();
    }

    public function eligibleTeamOptions(): array
    {
        $eligibleStaffIds = collect($this->eligibleStaffOptions())->pluck('id')->all();

        if ($eligibleStaffIds === []) {
            return [];
        }

        return Team::query()
            ->active()
            ->whereHas('members', fn (Builder $query): Builder => $query->whereKey($eligibleStaffIds))
            ->with(['members' => fn ($query) => $query->whereIn('users.id', $eligibleStaffIds)->select('users.id')])
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn (Team $team): array => [
                'id' => (int) $team->id,
                'name' => $team->name,
                'member_ids' => $team->members->pluck('id')->map(fn ($id): int => (int) $id)->values()->all(),
            ])
            ->all();
    }

    public function validateEligibleStaffIds(array $staffIds, bool $required): array
    {
        $staffIds = collect($staffIds)
            ->map(fn (mixed $staffId): int => (int) $staffId)
            ->filter()
            ->unique()
            ->values()
            ->all();

        $validIds = $this->eligibleStaffQuery()->whereKey($staffIds)->pluck('users.id')->map(fn ($id): int => (int) $id)->all();

        $validLookup = array_flip($validIds);
        $normalized = array_values(array_filter(
            $staffIds,
            fn (int $staffId): bool => isset($validLookup[$staffId])
        ));

        if (count($normalized) !== count($staffIds)) {
            throw ValidationException::withMessages([
                'settings.automation.eligible_staff_ids' => 'Choose only active staff who have CRM Leads access. Super Admin cannot be auto-assigned.',
            ]);
        }

        if ($required && $normalized === []) {
            throw ValidationException::withMessages([
                'settings.automation.eligible_staff_ids' => 'Select at least one eligible staff member for automatic assignment.',
            ]);
        }

        return $normalized;
    }

    public function logTransfer(CrmLead $lead, ?int $fromUserId, ?int $toUserId, ?int $userId, ?string $reason = null): void
    {
        CrmLeadTransfer::query()->create([
            'lead_id' => $lead->id,
            'from_user_id' => $fromUserId,
            'to_user_id' => $toUserId,
            'reason' => $reason,
            'transferred_by' => $userId,
        ]);
    }

    private function eligibleStaffQuery(): Builder
    {
        return User::query()
            ->where('users.user_type', 'admin')
            ->where('users.status', 'active')
            ->whereDoesntHave('roles', fn (Builder $query): Builder => $query->where('roles.slug', 'super-admin'))
            ->whereHas('roles', function (Builder $query): void {
                $query->where('roles.is_active', true)
                    ->whereHas('permissions', function (Builder $query): void {
                        $query->where('permissions.permission_key', self::REQUIRED_PERMISSION)
                            ->where('permissions.status', true);
                    });
            });
    }
}