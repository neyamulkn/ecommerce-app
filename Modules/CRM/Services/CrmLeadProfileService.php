<?php

namespace Modules\CRM\Services;

use App\Http\Resources\Admin\ProposalListResource;
use App\Http\Resources\Admin\QuotationListResource;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Modules\CRM\Models\CrmDocument;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmLeadTransfer;
use Modules\CRM\Models\CrmNote;

class CrmLeadProfileService
{
    public function __construct(
        private readonly CrmRecordAccessService $access,
        private readonly CrmFollowUpStatusService $followUpStatuses,
    ) {}

    public function profile(CrmLead $lead, ?User $user = null): array
    {
        $lead->load(['assignedStaff:id,name,email', 'creator:id,name,email', 'updater:id,name,email']);
        $leadRelation = $this->relatedQuery('lead', $lead->id);
        $isSuperAdmin = $user?->isSuperAdmin() === true;
        $permissionKeys = $isSuperAdmin ? [] : ($user?->getPermissionKeys() ?? []);
        $can = fn (string $permission): bool => $isSuperAdmin || in_array($permission, $permissionKeys, true);
        $followUpOnlyAccess = $this->access->isLeadFollowUpOnlyAccess($lead, $user);
        $canViewFollowUps = $can('crm-follow-ups');
        $canViewTasks = ! $followUpOnlyAccess && $can('task-management-tasks');
        $canViewNotes = ! $followUpOnlyAccess && $can('crm-notes');
        $canViewDocuments = ! $followUpOnlyAccess && $can('crm-documents');
        $followUpQuery = fn () => $leadRelation(CrmFollowUp::class)
            ->when($followUpOnlyAccess, fn ($query) => $query->where('assigned_to', $user?->id));

        $followUps = $canViewFollowUps
            ? $followUpQuery()->with(['assignedStaff:id,name,email', 'creator:id,name,email', 'updater:id,name,email'])->latest('follow_up_at')->limit(10)->get()
            : collect();
        $taskQuery = $canViewTasks ? $this->taskQuery('lead', $lead->id) : null;
        $tasks = $taskQuery ? (clone $taskQuery)->with(['assignedStaff:id,name,email', 'creator:id,name,email', 'updater:id,name,email'])->latest('deadline_at')->latest()->limit(10)->get() : collect();
        $notes = $canViewNotes
            ? $leadRelation(CrmNote::class)->with(['creator:id,name,email', 'updater:id,name,email'])->latest('is_pinned')->latest()->limit(10)->get()
            : collect();
        $documents = $canViewDocuments
            ? $leadRelation(CrmDocument::class)->with('uploadedBy:id,name,email')->latest()->limit(10)->get()
            : collect();
        $documents->each(function (CrmDocument $document): void {
            $document->setAttribute('url', Storage::disk($document->disk)->url($document->path));
        });
        $transfers = $followUpOnlyAccess
            ? collect()
            : $lead->transfers()
                ->with(['fromUser:id,name,email', 'toUser:id,name,email', 'transferredByUser:id,name,email'])
                ->latest()
                ->limit(10)
                ->get();

        $proposals = collect();

        if (! $followUpOnlyAccess && $can('proposals')) {
            $proposals = Proposal::query()
                ->visibleTo($user)
                ->with('assignee:id,name')
                ->where('lead_id', $lead->id)
                ->latest('proposal_date')
                ->latest()
                ->limit(50)
                ->get([
                    'id', 'proposal_no', 'revision_no', 'customer_type', 'assigned_to', 'billing_name', 'title',
                    'currency', 'total', 'status', 'proposal_date', 'expiry_date',
                    'converted_quotation_id', 'converted_invoice_id',
                ]);
        }

        $quotations = collect();

        if (! $followUpOnlyAccess && $can('quotations')) {
            $quotations = Quotation::query()
                ->visibleTo($user)
                ->with('assignee:id,name')
                ->where('lead_id', $lead->id)
                ->latest('issue_date')
                ->latest()
                ->limit(50)
                ->get([
                    'id', 'quotation_no', 'revision_no', 'customer_type', 'assigned_to', 'billing_name', 'subject',
                    'currency', 'total', 'status', 'issue_date', 'expiry_date', 'service_date',
                    'converted_invoice_id',
                ]);
        }

        $followUpStatusCounts = $canViewFollowUps ? $this->statusCounts($followUpQuery()) : [];
        $followUpTiming = $canViewFollowUps
            ? $this->followUpStatuses->scopeOngoing($followUpQuery())
                ->selectRaw('MIN(CASE WHEN follow_up_at >= ? THEN follow_up_at END) as next_follow_up_at', [now()])
                ->selectRaw('SUM(CASE WHEN follow_up_at < ? THEN 1 ELSE 0 END) as overdue_count', [now()])
                ->first()
            : null;
        $taskStatusCounts = $taskQuery ? $this->statusCounts(clone $taskQuery) : [];

        return [
            'lead' => $lead,
            'access' => [
                'read_only' => $followUpOnlyAccess,
                'reason' => $followUpOnlyAccess ? 'assigned_follow_up' : null,
            ],
            'analytics' => [
                'follow_up_count' => array_sum($followUpStatusCounts),
                'completed_follow_up_count' => (int) ($followUpStatusCounts['completed'] ?? 0),
                'pending_follow_up_count' => (int) ($followUpStatusCounts['pending'] ?? 0),
                'missed_follow_up_count' => (int) ($followUpStatusCounts['missed'] ?? 0),
                'follow_up_status_counts' => $followUpStatusCounts,
                'next_follow_up_at' => $this->iso($followUpTiming?->next_follow_up_at),
                'overdue_follow_up_count' => (int) ($followUpTiming?->overdue_count ?? 0),
                'document_count' => $canViewDocuments ? $leadRelation(CrmDocument::class)->count() : 0,
                'note_count' => $canViewNotes ? $leadRelation(CrmNote::class)->count() : 0,
                'task_count' => array_sum($taskStatusCounts),
                'completed_task_count' => (int) ($taskStatusCounts['completed'] ?? 0),
                'task_status_counts' => $taskStatusCounts,
                'overdue_task_count' => $taskQuery ? (clone $taskQuery)
                    ->whereIn('status', ['pending', 'in_progress'])
                    ->whereNotNull('deadline_at')
                    ->where('deadline_at', '<', now())
                    ->count() : 0,
                'open_task_count' => (int) ($taskStatusCounts['pending'] ?? 0) + (int) ($taskStatusCounts['in_progress'] ?? 0),
                'estimated_deal_value' => (float) $lead->estimated_deal_value,
            ],
            'related' => [
                'follow_ups' => $followUps,
                'tasks' => $tasks,
                'notes' => $notes,
                'documents' => $documents,
                'transfers' => $transfers,
                'proposals' => ProposalListResource::collection($proposals),
                'quotations' => QuotationListResource::collection($quotations),
            ],
            'activity_timeline' => $this->timeline($lead, $followUps, $tasks, $notes, $documents, $transfers),
        ];
    }

    public function duplicates(CrmLead $lead, ?User $user = null)
    {
        $query = CrmLead::query();
        $this->access->scopeToVisibleRecords($query, 'leads', $user);

        return $query
            ->whereKeyNot($lead->id)
            ->where(function ($query) use ($lead): void {
                $query
                    ->when($lead->email, fn ($query, string $email) => $query->orWhere('email', $email))
                    ->when($lead->phone, fn ($query, string $phone) => $query->orWhere('phone', $phone))
                    ->when($lead->company_name, fn ($query, string $company) => $query->orWhere('company_name', $company))
                    ->orWhere(function ($query) use ($lead): void {
                        $query->where('name', $lead->name)
                            ->when($lead->source, fn ($query, string $source) => $query->where('source', $source));
                    });
            })
            ->latest()
            ->limit(8)
            ->get(['id', 'lead_code', 'name', 'company_name', 'email', 'phone', 'source', 'status']);
    }

    private function statusCounts($query): array
    {
        return $query
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn (int|string $count): int => (int) $count)
            ->all();
    }

    private function relatedQuery(string $relatedEntity, int $relatedId): callable
    {
        $relatedTypes = $this->relatedMorphTypes($relatedEntity);

        return fn (string $model) => $model::query()
            ->where('related_id', $relatedId)
            ->whereIn('related_type', $relatedTypes);
    }

    private function taskQuery(string $relatedEntity, int $relatedId)
    {
        $model = 'Modules\\TaskManagement\\Models\\TaskManagementTask';

        if (! class_exists($model) || ! Schema::hasTable('task_management_tasks')) {
            return null;
        }

        return $this->relatedQuery($relatedEntity, $relatedId)($model);
    }

    private function relatedMorphTypes(string $relatedEntity): array
    {
        $model = CrmRecordService::RELATED_MODELS[$relatedEntity] ?? null;

        if (! $model) {
            return [];
        }

        return array_values(array_unique([
            (new $model)->getMorphClass(),
            $model,
        ]));
    }

    private function timeline(CrmLead $lead, ...$collections): array
    {
        $items = collect([[
            'type' => 'lead',
            'label' => 'Lead created',
            'detail' => $lead->subject ?: $lead->description ?: $lead->name,
            'status' => $lead->status,
            'actor' => $this->userName($lead->creator) ?? $this->userName($lead->assignedStaff),
            'assigned_to_name' => $this->userName($lead->assignedStaff),
            'hint' => 'Lead lifecycle',
            'at' => $lead->created_at?->toISOString(),
        ]]);

        if ($lead->converted_at) {
            $items->push([
                'type' => 'status_change',
                'label' => 'Lead converted',
                'detail' => 'Converted to customer',
                'status' => 'converted',
                'actor' => $this->userName($lead->updater) ?? $this->userName($lead->assignedStaff),
                'assigned_to_name' => $this->userName($lead->assignedStaff),
                'hint' => 'Lead lifecycle',
                'at' => $lead->converted_at->toISOString(),
            ]);
        }

        if ($lead->lost_at) {
            $items->push([
                'type' => 'status_change',
                'label' => 'Lead marked lost',
                'detail' => $lead->lost_reason_note ?: $lead->lost_reason ?: 'Lead lost',
                'status' => 'lost',
                'actor' => $this->userName($lead->updater) ?? $this->userName($lead->assignedStaff),
                'assigned_to_name' => $this->userName($lead->assignedStaff),
                'hint' => 'Lead lifecycle',
                'at' => $lead->lost_at->toISOString(),
            ]);
        } elseif (! $lead->converted_at && $lead->updated_at && $lead->created_at && $lead->updated_at->gt($lead->created_at)) {
            $items->push([
                'type' => 'status_change',
                'label' => 'Lead status updated',
                'detail' => 'Current status: '.str_replace('_', ' ', (string) $lead->status),
                'status' => $lead->status,
                'actor' => $this->userName($lead->updater) ?? $this->userName($lead->assignedStaff),
                'assigned_to_name' => $this->userName($lead->assignedStaff),
                'hint' => 'Status change',
                'at' => $lead->updated_at->toISOString(),
            ]);
        }

        foreach ($collections as $records) {
            foreach ($records as $record) {
                $items->push($this->timelineItem($record));
            }
        }

        return $items
            ->filter(fn (array $item): bool => filled($item['at']))
            ->sortByDesc('at')
            ->take(20)
            ->values()
            ->all();
    }

    private function timelineItem(mixed $record): array
    {
        if ($record instanceof CrmFollowUp) {
            return [
                'type' => 'follow_up',
                'label' => $this->followUpTitle($record),
                'detail' => $record->result ?: $record->follow_up_type,
                'status' => $record->status,
                'actor' => $this->userName($record->creator) ?? $this->userName($record->updater) ?? $this->userName($record->assignedStaff),
                'assigned_to_name' => $this->userName($record->assignedStaff),
                'hint' => 'Customer contact',
                'at' => $this->iso($record->completed_at ?? $record->created_at ?? $record->follow_up_at),
            ];
        }

        if ($this->isTaskRecord($record)) {
            return [
                'type' => 'task',
                'label' => $record->status === 'completed' ? 'Task completed' : 'Task added',
                'detail' => $record->description ?: $record->title,
                'status' => $record->status ?: $record->priority,
                'actor' => $this->userName($record->creator) ?? $this->userName($record->updater) ?? $this->userName($record->assignedStaff),
                'assigned_to_name' => $this->userName($record->assignedStaff),
                'hint' => 'Team work item',
                'at' => $this->iso($record->completed_at ?? $record->created_at ?? $record->deadline_at),
            ];
        }

        if ($record instanceof CrmNote) {
            return [
                'type' => 'note',
                'label' => 'Note added',
                'detail' => $record->note,
                'status' => $record->is_private ? 'private' : null,
                'actor' => $this->userName($record->creator) ?? $this->userName($record->updater),
                'hint' => 'Internal context',
                'at' => $this->iso($record->created_at),
            ];
        }

        if ($record instanceof CrmDocument) {
            return [
                'type' => 'document',
                'label' => 'Document uploaded',
                'detail' => $record->original_name ?: $record->document_type,
                'status' => $record->document_type,
                'actor' => $this->userName($record->uploadedBy),
                'hint' => 'Attached file',
                'at' => $this->iso($record->created_at),
            ];
        }

        if ($record instanceof CrmLeadTransfer) {
            return [
                'type' => 'transfer',
                'label' => 'Lead assigned',
                'detail' => ($record->fromUser?->name ?: 'Unassigned').' to '.($record->toUser?->name ?: 'Unassigned'),
                'status' => 'reassigned',
                'actor' => $this->userName($record->transferredByUser),
                'assigned_to_name' => $this->userName($record->toUser),
                'hint' => 'Ownership change',
                'at' => $this->iso($record->created_at),
            ];
        }

        return [
            'type' => class_basename($record),
            'label' => $record->title ?? $record->subject ?? 'Lead activity',
            'detail' => $record->status ?? $record->priority ?? null,
            'status' => $record->status ?? null,
            'actor' => null,
            'hint' => 'Lead activity',
            'at' => $this->iso($record->created_at ?? null),
        ];
    }

    private function isTaskRecord(mixed $record): bool
    {
        return is_object($record)
            && is_a($record, 'Modules\\TaskManagement\\Models\\TaskManagementTask');
    }

    private function followUpTitle(CrmFollowUp $followUp): string
    {
        return match ($followUp->status) {
            'completed' => 'Follow-up completed',
            'missed' => 'Follow-up missed',
            'cancelled' => 'Follow-up cancelled',
            default => 'Follow-up scheduled',
        };
    }

    private function userName(mixed $user): ?string
    {
        return $user?->name;
    }

    private function iso(mixed $value): ?string
    {
        return filled($value) ? TimezoneDateTime::forDisplay($value, 'UTC')->toISOString() : null;
    }
}
