<?php

namespace Modules\CRM\Services;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;

class CrmRecordAccessService
{
    public function scopeToVisibleRecords(Builder $query, string $entity, ?User $user): void
    {
        if ($this->canViewAllRecords($user, $entity)) {
            return;
        }

        if (! $user) {
            $query->whereRaw('1 = 0');

            return;
        }

        if ($this->hasAssignedStaff($entity)) {
            $query->where(function (Builder $query) use ($entity, $user): void {
                $query->where('assigned_to', $user->id);

                if ($entity === 'leads') {
                    $query->orWhere('created_by', $user->id);
                }
            });

            return;
        }

        match ($entity) {
            'notes' => $query->where('created_by', $user->id),
            'documents' => $query->where('uploaded_by', $user->id),
            default => null,
        };
    }

    public function authorizeRecordAccess(string $entity, Model $record, ?User $user, bool $allowAssignedFollowUpLead = false): void
    {
        if ($this->canAccessRecord($entity, $record, $user, $allowAssignedFollowUpLead)) {
            return;
        }

        throw new AuthorizationException('You can only access CRM records assigned to you.');
    }

    public function canViewAllRecords(?User $user, ?string $entity = null): bool
    {
        if ($user?->isSuperAdmin() === true) {
            return true;
        }

        return $entity === 'leads' && $user?->hasPermission('crm-leads-view-all') === true;
    }

    public function hasAssignedStaff(string $entity): bool
    {
        return in_array($entity, ['customers', 'leads', 'follow-ups', 'tasks'], true);
    }

    public function isLeadFollowUpOnlyAccess(CrmLead $lead, ?User $user): bool
    {
        if (! $user || $this->canViewAllRecords($user, 'leads')) {
            return false;
        }

        if ((int) $lead->assigned_to === (int) $user->id || (int) $lead->created_by === (int) $user->id) {
            return false;
        }

        return $this->hasAssignedFollowUp($lead, $user);
    }

    private function canAccessRecord(string $entity, Model $record, ?User $user, bool $allowAssignedFollowUpLead = false): bool
    {
        if ($this->canViewAllRecords($user, $entity)) {
            return true;
        }

        if (! $user) {
            return false;
        }

        if ($this->hasAssignedStaff($entity)) {
            if ($this->canAccessThroughAssignedLead($entity, $record, $user)) {
                return true;
            }

            if ((int) $record->getAttribute('assigned_to') === (int) $user->id
                || ($entity === 'leads' && (int) $record->getAttribute('created_by') === (int) $user->id)) {
                return true;
            }

            return $allowAssignedFollowUpLead
                && $entity === 'leads'
                && $record instanceof CrmLead
                && $this->hasAssignedFollowUp($record, $user);
        }

        if ($this->canAccessThroughAssignedLead($entity, $record, $user)) {
            return true;
        }

        return match ($entity) {
            'notes' => (int) $record->getAttribute('created_by') === (int) $user->id,
            'documents' => (int) $record->getAttribute('uploaded_by') === (int) $user->id,
            default => true,
        };
    }

    private function hasAssignedFollowUp(CrmLead $lead, User $user): bool
    {
        return CrmFollowUp::query()
            ->whereIn('related_type', array_values(array_unique([$lead->getMorphClass(), CrmLead::class])))
            ->where('related_id', $lead->id)
            ->where('assigned_to', $user->id)
            ->exists();
    }

    private function canAccessThroughAssignedLead(string $entity, Model $record, User $user): bool
    {
        if (! in_array($entity, ['follow-ups', 'tasks', 'notes', 'documents'], true)) {
            return false;
        }

        $leadId = $this->leadIdForRecord($entity, $record);

        if (! $leadId) {
            return false;
        }

        return CrmLead::query()
            ->whereKey($leadId)
            ->where(function (Builder $query) use ($user): void {
                $query->where('assigned_to', $user->id)
                    ->orWhere('created_by', $user->id);
            })
            ->exists();
    }

    private function leadIdForRecord(string $entity, Model $record): ?int
    {
        $leadTypes = [
            (new CrmLead)->getMorphClass(),
            CrmLead::class,
        ];

        if (! in_array((string) $record->getAttribute('related_type'), $leadTypes, true)) {
            return null;
        }

        return $record->getAttribute('related_id') ? (int) $record->getAttribute('related_id') : null;
    }
}
