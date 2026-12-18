<?php

namespace Modules\CRM\Services;

use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Models\SettingOption;
use App\Models\User;
use App\Services\CustomerPortalService;
use App\Services\CustomerService;
use App\Services\SettingOptionService;
use App\Support\TimezoneDateTime;
use App\Support\UniqueIdGenerator;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmDocument;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmNote;
use Modules\CRM\Models\CrmPipelineStage;
use RuntimeException;
use ZipArchive;

class CrmRecordService
{
    public const LEAD_WORK_QUEUES = ['today', 'overdue', 'upcoming', 'no_follow_up', 'not_contacted'];

    private const LEAD_ADDRESS_FIELDS = [
        'country' => 'present_country',
        'state' => 'present_state',
        'city' => 'present_city',
        'zip_code' => 'present_postal_code',
        'address' => 'present_address',
    ];

    public const ENTITY_MODELS = [
        'customers' => CrmCustomer::class,
        'leads' => CrmLead::class,
        'follow-ups' => CrmFollowUp::class,
        'notes' => CrmNote::class,
        'documents' => CrmDocument::class,
        'setting-options' => SettingOption::class,
        'pipeline-stages' => CrmPipelineStage::class,
    ];

    public const RELATED_MODELS = [
        'customer' => CrmCustomer::class,
        'lead' => CrmLead::class,
    ];

    public function __construct(
        private readonly CrmSettingsService $settingsService,
        private readonly CrmRecordAccessService $access,
        private readonly CrmDocumentStorageService $documents,
        private readonly CrmLeadAssignmentService $leadAssignment,
        private readonly CrmCustomerProfileService $customerProfiles,
        private readonly CrmLeadProfileService $leadProfiles,
        private readonly CustomerService $customers,
        private readonly CustomerPortalService $customerPortal,
        private readonly SettingOptionService $settingOptions,
        private readonly CrmFollowUpStatusService $followUpStatuses,
        private readonly CrmFollowUpAssignmentNotificationService $followUpAssignments,
    ) {}

    public function list(string $entity, array $filters, ?User $user = null): LengthAwarePaginator
    {
        $query = $this->filteredRecordQuery($entity, $filters, $user);

        if ($entity === 'customers') {
            $query->with('portalUser:id,name,email');
        }

        if (in_array($entity, ['customers', 'leads', 'follow-ups'], true)) {
            $query->with('assignedStaff:id,name,email');
        }

        if (in_array($entity, ['follow-ups', 'notes', 'documents'], true)) {
            $query->with('related');
        }

        // The Leads table asks for notes only while its Notes column is shown, and only
        // people who can see notes on the lead page get them here too.
        if ($entity === 'leads' && filter_var($filters['include_notes'] ?? false, FILTER_VALIDATE_BOOLEAN) && $this->canViewNotes($user)) {
            $query->withCount('notes')->with([
                'latestNote' => fn ($note) => $note
                    ->select('crm_notes.id', 'crm_notes.related_type', 'crm_notes.related_id', 'crm_notes.note', 'crm_notes.created_at', 'crm_notes.created_by')
                    ->with('creator:id,name'),
            ]);
        }

        if ($entity === 'notes') {
            $query->with('creator:id,name');
        } elseif ($entity === 'documents') {
            $query->with('uploadedBy:id,name');
        }

        $perPage = max(1, min((int) ($filters['per_page'] ?? 15), 200));

        $this->applyListOrdering($query, $entity, $filters);

        return $query->paginate($perPage);
    }

    public function leadExportQuery(array $filters, ?User $user = null): Builder
    {
        return $this->filteredRecordQuery('leads', $filters, $user);
    }

    public function followUpSummary(array $filters, ?User $user = null): array
    {
        unset($filters['follow_up_scope']);

        $query = $this->filteredRecordQuery('follow-ups', $filters, $user);
        $now = now();
        $todayStart = TimezoneDateTime::startOfDay();
        $tomorrowStart = TimezoneDateTime::startOfDay(now(business_timezone())->addDay()->toDateString());

        return [
            'total' => (clone $query)->count(),
            'pending' => (clone $query)->where('status', 'pending')->count(),
            'today' => $this->followUpStatuses->scopeOngoing(clone $query)
                ->where('follow_up_at', '>=', $todayStart)
                ->where('follow_up_at', '<', $tomorrowStart)
                ->count(),
            'upcoming' => $this->settingsService->scopeUpcomingFollowUps($this->followUpStatuses->scopeOngoing(clone $query))->count(),
            'upcoming_days' => $this->settingsService->upcomingFollowUpDays(),
            'overdue' => $this->followUpStatuses->scopeOngoing(clone $query)
                ->whereNotNull('follow_up_at')
                ->where('follow_up_at', '<', $now)
                ->count(),
            'assigned' => (clone $query)->whereNotNull('assigned_to')->count(),
        ];
    }

    private function filteredRecordQuery(string $entity, array $filters, ?User $user = null): Builder
    {
        $model = $this->modelClass($entity);
        $query = $model::query();
        $search = trim((string) ($filters['search'] ?? ''));

        $this->access->scopeToVisibleRecords($query, $entity, $user);

        if ($entity === 'setting-options') {
            $query->forModule('crm');
        }

        $query->when($search !== '', function ($query) use ($entity, $search): void {
            $columns = match ($entity) {
                'customers' => ['customer_code', 'name', 'company_name', 'email', 'phone', 'customer_group'],
                'leads' => ['lead_code', 'name', 'company_name', 'email', 'phone', 'subject', 'interested_module', 'quality_rating'],
                'follow-ups' => ['follow_up_type', 'description', 'result', 'status'],
                'notes' => ['note'],
                'documents' => ['original_name', 'document_type'],
                default => ['name', 'key'],
            };

            $query->where(function ($query) use ($columns, $search): void {
                foreach ($columns as $column) {
                    $query->orWhere($column, 'like', "%{$search}%");
                }
            });
        });

        foreach ($this->filterableColumns($entity) as $column) {
            if (filled($filters[$column] ?? null)) {
                $query->where($column, $filters[$column]);
            }
        }

        $this->applyEntityFilters($query, $entity, $filters);

        return $query;
    }

    private function filterableColumns(string $entity): array
    {
        return match ($entity) {
            'customers' => ['status', 'priority', 'source', 'customer_type', 'customer_group', 'assigned_to', 'portal_enabled'],
            'leads' => ['status', 'priority', 'source', 'customer_id', 'assigned_to'],
            'follow-ups' => ['status', 'assigned_to'],
            'notes' => ['created_by'],
            'documents' => ['document_type', 'uploaded_by'],
            'setting-options' => ['group'],
            default => [],
        };
    }

    private function canViewNotes(?User $user): bool
    {
        return $user !== null && ($user->isSuperAdmin() || in_array('crm-notes', $user->getPermissionKeys(), true));
    }

    public function leadSummary(?User $user = null): array
    {
        $baseQuery = CrmLead::query();
        $this->access->scopeToVisibleRecords($baseQuery, 'leads', $user);

        $activeStageKeys = CrmPipelineStage::query()
            ->where('entity_type', 'lead')
            ->where('is_won', false)
            ->where('is_lost', false)
            ->orderBy('sort_order')
            ->pluck('key');
        $configuredDefault = (string) $this->settingsService->value('general.default_lead_status', 'new');
        $defaultLeadStatus = $activeStageKeys->contains($configuredDefault)
            ? $configuredDefault
            : ($activeStageKeys->first() ?: 'new');
        $counts = (clone $baseQuery)
            ->selectRaw('COUNT(*) as all_leads')
            ->selectRaw(
                'SUM(CASE WHEN converted_at IS NULL AND status NOT IN (?, ?, ?) THEN 1 ELSE 0 END) as open_leads',
                ['converted', 'won', 'lost']
            )
            ->selectRaw(
                'SUM(CASE WHEN converted_at IS NULL AND status = ? THEN 1 ELSE 0 END) as new_leads',
                [$defaultLeadStatus]
            )
            ->selectRaw('SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as lost_leads', ['lost'])
            ->selectRaw(
                'SUM(CASE WHEN converted_at IS NOT NULL OR status IN (?, ?) THEN 1 ELSE 0 END) as converted_leads',
                ['converted', 'won']
            )
            ->first();
        $openLeadCount = (int) ($counts?->open_leads ?? 0);
        // The four work-queue counts in one round trip, each a scalar sub-query.
        $queueCounts = DB::query();
        foreach (['today', 'overdue', 'no_follow_up', 'not_contacted'] as $timing) {
            $queueCounts->selectSub($this->leadFollowUpSummaryQuery(clone $baseQuery, $timing)->toBase()->selectRaw('COUNT(*)'), $timing);
        }
        $queueCounts = $queueCounts->first();

        return [
            'all_leads' => (int) ($counts?->all_leads ?? 0),
            'total_leads' => $openLeadCount,
            'new_lead_status' => $defaultLeadStatus,
            'new_leads' => (int) ($counts?->new_leads ?? 0),
            'active_pipeline' => $openLeadCount,
            'lost_leads' => (int) ($counts?->lost_leads ?? 0),
            'converted_leads' => (int) ($counts?->converted_leads ?? 0),
            'today_follow_up_leads' => (int) ($queueCounts?->today ?? 0),
            'overdue_follow_up_leads' => (int) ($queueCounts?->overdue ?? 0),
            'no_follow_up_leads' => (int) ($queueCounts?->no_follow_up ?? 0),
            'not_contacted_leads' => (int) ($queueCounts?->not_contacted ?? 0),
            // Lead count per pipeline status, used by the status cards on the Leads page.
            'status_counts' => (clone $baseQuery)
                ->reorder()
                ->select('status', DB::raw('COUNT(*) as aggregate'))
                ->groupBy('status')
                ->pluck('aggregate', 'status')
                ->map(fn ($count): int => (int) $count),
        ];
    }

    public function leadDocumentsZip(CrmLead $lead, ?User $user = null): array
    {
        $documents = $lead->documents()
            ->latest()
            ->get()
            ->filter(function (CrmDocument $document) use ($user): bool {
                if (! $this->access->canViewAllRecords($user, 'documents')) {
                    $this->access->authorizeRecordAccess('documents', $document, $user);
                }

                return filled($document->disk) && filled($document->path) && Storage::disk($document->disk)->exists($document->path);
            })
            ->values();

        if ($documents->isEmpty()) {
            throw ValidationException::withMessages([
                'documents' => 'No downloadable documents are available for this lead.',
            ]);
        }

        $directory = storage_path('app/crm/document-downloads');

        if (! is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        $filename = Str::slug($lead->lead_code ?: 'lead-'.$lead->id).'-documents-'.now()->format('Ymd-His').'.zip';
        $zipPath = $directory.DIRECTORY_SEPARATOR.$filename;
        $zip = new ZipArchive;

        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Unable to prepare CRM document download.');
        }

        $usedNames = [];

        foreach ($documents as $document) {
            $absolutePath = Storage::disk($document->disk)->path($document->path);

            if (! is_file($absolutePath)) {
                continue;
            }

            $zip->addFile($absolutePath, $this->uniqueZipEntryName($document, $usedNames));
        }

        $zip->close();

        if (! is_file($zipPath) || filesize($zipPath) === 0) {
            @unlink($zipPath);

            throw ValidationException::withMessages([
                'documents' => 'No downloadable documents are available for this lead.',
            ]);
        }

        return [
            'path' => $zipPath,
            'name' => $filename,
        ];
    }

    public function create(string $entity, array $data, ?User $user = null): Model
    {
        return DB::transaction(function () use ($entity, $data, $user): Model {
            $userId = $user?->id;
            $customerPortalData = $entity === 'customers' ? $data : [];
            $nextAssignedTo = $entity === 'follow-ups' && filled($data['next_assigned_to'] ?? null)
                ? (int) $data['next_assigned_to']
                : null;
            $nextPurpose = $entity === 'follow-ups' ? ($data['next_follow_up_purpose'] ?? null) : null;
            unset($data['next_assigned_to'], $data['next_follow_up_purpose']);
            $data = $this->normalizePayload($entity, $data, $user);
            $model = $this->modelClass($entity);

            if ($entity === 'leads') {
                $data = $this->prepareLeadStatusData(null, $data);
            }

            if ($entity === 'follow-ups') {
                $data = $this->prepareFollowUpOutcomeData(null, $data);
            }

            if ($entity === 'pipeline-stages') {
                $this->ensureActivePipelineStageData($data);
            }

            if ($entity === 'documents' && isset($data['file']) && $data['file'] instanceof UploadedFile) {
                $data = $this->documents->store($data, $userId);
            }

            $record = $entity === 'customers'
                ? CrmCustomer::query()->findOrFail($this->customers->create($data, $user)->id)
                : $model::query()->create($data);

            if ($record instanceof CrmPipelineStage) {
                $this->syncPipelineStageFlags($record);
            }

            if ($record instanceof SettingOption) {
                $this->settingOptions->syncDefault($record, $userId);
            }

            if ($record instanceof CrmLead && $record->assigned_to) {
                $this->leadAssignment->logTransfer($record, null, (int) $record->assigned_to, $userId, 'Initial lead assignment');
            }

            if ($record instanceof CrmLead) {
                $this->createInitialFollowUpFromLead($record, $userId);
            }

            if ($record instanceof CrmCustomer && (bool) ($customerPortalData['portal_enabled'] ?? false)) {
                $this->prepareCustomerPortalAccess($record, $customerPortalData, $user);
                $record = $record->refresh();
            }

            if ($record instanceof CrmFollowUp) {
                $this->syncLeadFromFollowUp($record, $userId, $nextAssignedTo, $nextPurpose);
            }

            return $record;
        });
    }

    public function update(string $entity, Model $record, array $data, ?User $user = null): Model
    {
        return DB::transaction(function () use ($entity, $record, $data, $user): Model {
            $userId = $user?->id;
            $transferReason = $data['transfer_reason'] ?? null;
            $nextAssignedTo = $record instanceof CrmFollowUp && filled($data['next_assigned_to'] ?? null)
                ? (int) $data['next_assigned_to']
                : null;
            $nextPurpose = $record instanceof CrmFollowUp ? ($data['next_follow_up_purpose'] ?? null) : null;
            unset($data['next_assigned_to'], $data['next_follow_up_purpose']);
            $data = $this->normalizePayload($entity, $data, $user, false, $record);

            if (
                $record instanceof CrmLead
                && $record->converted_at
            ) {
                throw ValidationException::withMessages([
                    'lead' => 'A converted lead is read-only. Update the linked customer instead.',
                ]);
            }

            if ($record instanceof CrmLead) {
                $data = $this->prepareLeadStatusData($record, $data);
            }

            if ($record instanceof CrmFollowUp) {
                $data = $this->prepareFollowUpOutcomeData($record, $data);
            }

            if ($record instanceof CrmPipelineStage && $this->isFixedPipelineOutcome($record)) {
                // Converted and Lost stay locked; only their Leads page card can be switched.
                $record->update(['show_in_summary' => (bool) ($data['show_in_summary'] ?? $record->show_in_summary)]);

                return $record->refresh();
            }

            if ($record instanceof CrmPipelineStage) {
                $this->ensurePipelineStageIsEditable($record);
                $this->ensureActivePipelineStageData($data);
            }

            if ($entity === 'documents' && isset($data['file']) && $data['file'] instanceof UploadedFile) {
                $data = $this->documents->store($data, $userId);
            }

            if ($record instanceof CrmLead && array_key_exists('status', $data) && ! array_key_exists('sort_order', $data) && (string) $record->status !== (string) $data['status']) {
                $data['sort_order'] = $this->nextLeadSortOrder((string) $data['status']);
            }

            $previousAssignedTo = $record instanceof CrmLead ? $record->assigned_to : null;
            $resetFollowUpReminder = $record instanceof CrmFollowUp && $this->followUpReminderChanged($record, $data);

            if ($resetFollowUpReminder) {
                $data['reminder_sent_at'] = null;
            }

            if ($record instanceof CrmCustomer) {
                $this->customers->update($record, $data, $user);
            } else {
                $record->update($data);
            }

            if ($record instanceof CrmPipelineStage) {
                $this->syncPipelineStageFlags($record);
            }

            if ($record instanceof SettingOption) {
                $this->settingOptions->syncDefault($record, $userId);
            }

            if ($record instanceof CrmLead && array_key_exists('assigned_to', $data) && (int) $previousAssignedTo !== (int) $record->assigned_to) {
                $this->leadAssignment->logTransfer($record, $previousAssignedTo ? (int) $previousAssignedTo : null, $record->assigned_to ? (int) $record->assigned_to : null, $userId, $transferReason);
            }

            if ($record instanceof CrmFollowUp) {
                $this->syncLeadFromFollowUp($record, $userId, $nextAssignedTo, $nextPurpose);
            }

            $record = $record->refresh();

            if (in_array($entity, ['customers', 'leads', 'follow-ups'], true)) {
                $record->loadMissing('assignedStaff:id,name,email');
            }

            if (in_array($entity, ['follow-ups', 'notes', 'documents'], true)) {
                $record->loadMissing('related');
            }

            if ($entity === 'notes') {
                $record->loadMissing('creator:id,name');
            } elseif ($entity === 'documents') {
                $record->loadMissing('uploadedBy:id,name');
            }

            return $record;
        });
    }

    private function prepareLeadStatusData(?CrmLead $lead, array $data): array
    {
        if (! array_key_exists('status', $data)) {
            return $data;
        }

        $status = (string) $data['status'];

        $this->ensureKnownLeadStatus($status);

        if (in_array($status, ['converted', 'won'], true)) {
            throw ValidationException::withMessages([
                'status' => 'Use Convert Lead to Customer to complete a lead conversion.',
            ]);
        }

        if ($status === 'lost') {
            if ($lead?->status !== 'lost' && blank($data['lost_reason'] ?? null)) {
                throw ValidationException::withMessages([
                    'lost_reason' => 'Select a reason before marking this lead as lost.',
                ]);
            }

            $data['lost_at'] = $lead?->lost_at ?? now();

            return $data;
        }

        if ($lead?->status === 'lost') {
            $data['lost_at'] = null;
            $data['lost_reason'] = null;
            $data['lost_reason_note'] = null;
        }

        return $data;
    }

    public function delete(Model $record): void
    {
        if ($record instanceof CrmPipelineStage) {
            $this->ensurePipelineStageIsEditable($record);
        }

        if ($record instanceof CrmLead) {
            $this->deleteLeadPermanently($record);

            return;
        }

        $record->delete();
    }

    private function deleteLeadPermanently(CrmLead $lead): void
    {
        $relatedTypes = array_values(array_unique([
            $lead->getMorphClass(),
            CrmLead::class,
        ]));
        $documents = CrmDocument::withTrashed()
            ->where('related_id', $lead->getKey())
            ->whereIn('related_type', $relatedTypes)
            ->get(['id', 'disk', 'path']);

        DB::transaction(function () use ($lead, $relatedTypes): void {
            CrmFollowUp::withTrashed()
                ->where('related_id', $lead->getKey())
                ->whereIn('related_type', $relatedTypes)
                ->forceDelete();
            CrmNote::withTrashed()
                ->where('related_id', $lead->getKey())
                ->whereIn('related_type', $relatedTypes)
                ->forceDelete();
            CrmDocument::withTrashed()
                ->where('related_id', $lead->getKey())
                ->whereIn('related_type', $relatedTypes)
                ->forceDelete();

            $taskModel = 'Modules\\TaskManagement\\Models\\TaskManagementTask';
            if (class_exists($taskModel) && Schema::hasTable('task_management_tasks')) {
                $taskModel::withTrashed()
                    ->where('related_id', $lead->getKey())
                    ->whereIn('related_type', $relatedTypes)
                    ->get()
                    ->each->forceDelete();
            }

            DB::table('sales_documents')
                ->where('lead_id', $lead->getKey())
                ->update([
                    'lead_id' => null,
                    'customer_type' => $lead->customer_id ? 'existing' : 'walk_in',
                    'customer_id' => $lead->customer_id,
                ]);

            foreach (['channel_contacts', 'crm_contact_submission_links'] as $table) {
                if (Schema::hasTable($table)) {
                    $foreignKey = $table === 'channel_contacts' ? 'crm_lead_id' : 'lead_id';
                    DB::table($table)
                        ->where($foreignKey, $lead->getKey())
                        ->update([$foreignKey => null]);
                }
            }

            $lead->forceDelete();
        });

        $documents->each(function (CrmDocument $document): void {
            if (filled($document->disk) && filled($document->path)) {
                Storage::disk($document->disk)->delete($document->path);
            }
        });
    }

    public function bulkLeadAction(array $payload, ?User $user = null): array
    {
        if ($payload['action'] === 'schedule_follow_up') {
            return $this->scheduleLeadFollowUps($payload, $user);
        }

        $ids = array_values(array_unique($payload['selection']['ids']));
        $query = CrmLead::query()->whereKey($ids);
        $this->access->scopeToVisibleRecords($query, 'leads', $user);
        $leads = $query->get();
        $processed = 0;

        foreach ($leads as $lead) {
            if ($lead->converted_at && $payload['action'] !== 'delete') {
                continue;
            }

            match ($payload['action']) {
                'change_status' => $this->update('leads', $lead, ['status' => $payload['values']['status']], $user),
                'assign' => $this->update('leads', $lead, ['assigned_to' => $payload['values']['assigned_to']], $user),
                'delete' => $this->delete($lead),
            };

            $processed++;
        }

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    private function scheduleLeadFollowUps(array $payload, ?User $user): array
    {
        if (! $user?->hasPermission('crm-leads') || ! $user->hasPermission('crm-follow-ups-create')) {
            throw new \Illuminate\Auth\Access\AuthorizationException;
        }

        $values = $payload['values'];
        if (! $user->isSuperAdmin() && (int) $values['assigned_to'] !== (int) $user->id) {
            throw ValidationException::withMessages(['values.assigned_to' => 'You can only schedule follow-ups assigned to yourself.']);
        }

        return DB::transaction(function () use ($payload, $values, $user): array {
            $ids = array_values(array_unique($payload['selection']['ids']));
            $query = CrmLead::query()->whereKey($ids);
            $this->access->scopeToVisibleRecords($query, 'leads', $user);
            $leads = $query->orderBy('id')->lockForUpdate()->get();
            $scheduledIds = $this->followUpStatuses->scopeOngoing(CrmFollowUp::query())
                ->whereIn('related_type', array_unique([(new CrmLead)->getMorphClass(), CrmLead::class]))
                ->whereIn('related_id', $leads->modelKeys())
                ->whereNotNull('follow_up_at')
                ->pluck('related_id')->flip();
            $processed = 0;
            $skipped = [];

            foreach ($leads as $lead) {
                $reason = $lead->converted_at || in_array($lead->status, ['converted', 'won', 'lost'], true)
                    ? 'Lead is closed'
                    : ($scheduledIds->has($lead->id) ? 'Already has an ongoing follow-up' : null);

                if ($reason) {
                    $skipped[] = ['id' => $lead->id, 'name' => $lead->name ?: $lead->lead_code, 'reason' => $reason];

                    continue;
                }

                $followUp = $this->create('follow-ups', [
                    'related_entity' => 'lead',
                    'related_id' => $lead->id,
                    'follow_up_type' => $values['follow_up_type'],
                    'follow_up_at' => $values['follow_up_at'],
                    'assigned_to' => $values['assigned_to'],
                    'description' => $values['description'],
                    'send_reminder' => $values['send_reminder'],
                    'status' => 'pending',
                ], $user);
                DB::afterCommit(fn () => $this->followUpAssignments->send($followUp, $lead, (int) $followUp->assigned_to, $user->id));
                $processed++;
            }

            return [
                'action' => 'schedule_follow_up',
                'requested_count' => count($ids),
                'processed_count' => $processed,
                'skipped_count' => count($ids) - $processed,
                'unavailable_count' => count($ids) - $leads->count(),
                'skipped' => $skipped,
            ];
        });
    }

    public function reorderLeads(array $items, ?User $user = null): Collection
    {
        $items = collect($items)
            ->map(fn (array $item): array => [
                'id' => (int) $item['id'],
                'status' => (string) $item['status'],
                'sort_order' => (int) $item['sort_order'],
            ])
            ->values();
        $ids = $items->pluck('id')->all();
        $query = CrmLead::query()->whereIn('id', $ids);
        $this->access->scopeToVisibleRecords($query, 'leads', $user);

        $leads = $query
            ->get()
            ->keyBy('id');

        if ($leads->count() !== count($ids)) {
            throw ValidationException::withMessages([
                'leads' => 'One or more leads are not available for reordering.',
            ]);
        }

        if ($leads->contains(fn (CrmLead $lead): bool => $lead->converted_at !== null || in_array($lead->status, ['converted', 'won', 'lost'], true))) {
            throw ValidationException::withMessages([
                'leads' => 'Converted or closed leads cannot be reordered. Reopen a lost lead first.',
            ]);
        }

        if ($items->contains(fn (array $item): bool => in_array($item['status'], ['converted', 'won', 'lost'], true))) {
            throw ValidationException::withMessages([
                'leads' => 'Pipeline reordering cannot set a terminal lead status.',
            ]);
        }

        DB::transaction(function () use ($items, $leads, $user): void {
            foreach ($items as $item) {
                $lead = $leads->get($item['id']);

                $lead->update([
                    'status' => $item['status'],
                    'sort_order' => $item['sort_order'],
                    'updated_by' => $user?->id,
                ]);
            }
        });

        return CrmLead::query()
            ->with('assignedStaff:id,name,email')
            ->whereIn('id', $ids)
            ->orderBy('status')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }

    public function convertLead(CrmLead $lead, array $data, ?User $user = null, bool $checkCustomerAccess = true): CrmCustomer
    {
        return DB::transaction(function () use ($lead, $data, $user, $checkCustomerAccess): CrmCustomer {
            $data = $this->normalizeConvertedCustomerNames($lead, $data);
            $userId = $user?->id;
            $existingCustomer = $lead->customer()->first();

            if ($existingCustomer) {
                return $existingCustomer;
            }

            $portalEnabled = (bool) ($data['portal_enabled'] ?? false);
            $matchedCustomer = $this->selectedCustomerForConversion($lead, $data, $user, $checkCustomerAccess);

            if ($matchedCustomer) {
                $this->prepareExistingCustomerForConvertedLead($matchedCustomer, $lead, $data, $portalEnabled, $user);

                return $this->finalizeLeadConversion($lead, $matchedCustomer, $userId);
            }

            $metadata = [
                'created_from' => 'crm_lead',
                'converted_from_lead_id' => $lead->id,
                'converted_at' => now()->toISOString(),
                'converted_by' => $userId,
            ];

            $assignedTo = $this->convertedCustomerAssignedTo($lead, $data);
            $address = [];

            foreach (self::LEAD_ADDRESS_FIELDS as $field => $presentField) {
                $address[$field] = $data[$field] ?? $lead->{$field} ?? null;
                $address[$presentField] = $address[$field];
            }

            $coreCustomer = $this->customers->create([
                'customer_type' => $data['customer_type'] ?? 'individual',
                'name' => $data['name'] ?? $lead->name,
                'first_name' => $data['first_name'] ?? null,
                'last_name' => $data['last_name'] ?? null,
                'company_name' => $data['company_name'] ?? $lead->company_name,
                'contact_person' => $data['contact_person'] ?? null,
                'email' => $data['email'] ?? $lead->email ?? $data['portal_email'] ?? null,
                'phone' => $data['phone'] ?? $lead->phone,
                'alternate_phone' => $data['alternate_phone'] ?? null,
                'whatsapp_number' => $data['whatsapp_number'] ?? $lead->whatsapp_number,
                'preferred_contact_channel' => $data['preferred_contact_channel'] ?? null,
                'preferred_language' => $data['preferred_language'] ?? null,
                ...$address,
                'website' => $data['website'] ?? $lead->website,
                'tags' => $data['tags'] ?? $lead->tags,
                'source' => $data['source'] ?? $lead->source,
                'status' => 'active',
                'priority' => $data['priority'] ?? $lead->priority ?? 'medium',
                'customer_group' => $data['customer_group'] ?? null,
                'assigned_to' => $assignedTo,
                'portal_enabled' => false,
                'portal_user_id' => null,
                'metadata' => $metadata,
            ], $user);
            $customer = CrmCustomer::query()->findOrFail($coreCustomer->id);

            if ($portalEnabled) {
                $this->prepareCustomerPortalAccess($customer, $data, $user);
            }

            return $this->finalizeLeadConversion($lead, $customer, $userId);
        });
    }

    private function selectedCustomerForConversion(CrmLead $lead, array $data, ?User $user, bool $checkCustomerAccess): ?CrmCustomer
    {
        if (blank($data['existing_customer_id'] ?? null)) {
            return null;
        }

        $customer = CrmCustomer::query()->findOrFail((int) $data['existing_customer_id']);

        if ($checkCustomerAccess) {
            $this->access->authorizeRecordAccess('customers', $customer, $user);
        }

        $email = $data['email'] ?? $lead->email;
        $phone = $data['phone'] ?? $lead->phone;
        $emailMatches = filled($email) && filled($customer->email)
            && strcasecmp(trim((string) $email), trim((string) $customer->email)) === 0;
        $phoneMatches = filled($phone) && filled($customer->phone)
            && trim((string) $phone) === trim((string) $customer->phone);

        if (! $emailMatches && ! $phoneMatches) {
            throw ValidationException::withMessages([
                'existing_customer_id' => ['The selected customer no longer matches this lead email or phone.'],
            ]);
        }

        if ($phoneMatches && filled($email) && filled($customer->email) && ! $emailMatches) {
            throw ValidationException::withMessages([
                'existing_customer_id' => ['The selected customer has a different email. Verify the record before linking a shared phone number.'],
            ]);
        }

        return $customer;
    }

    private function prepareExistingCustomerForConvertedLead(CrmCustomer $customer, CrmLead $lead, array $data, bool $portalEnabled, ?User $user): void
    {
        $userId = $user?->id;
        $updates = [
            'updated_by' => $userId,
        ];

        foreach ([
            'customer_type',
            'name',
            'first_name',
            'last_name',
            'company_name',
            'contact_person',
            'email',
            'phone',
            'alternate_phone',
            'whatsapp_number',
            'preferred_contact_channel',
            'preferred_language',
            'country',
            'state',
            'city',
            'zip_code',
            'address',
            'website',
            'tags',
            'source',
            'priority',
            'customer_group',
        ] as $field) {
            $presentField = self::LEAD_ADDRESS_FIELDS[$field] ?? null;

            if ($presentField !== null && filled($customer->{$presentField})) {
                continue;
            }

            $value = $data[$field] ?? $lead->{$field} ?? null;

            if (blank($customer->{$field}) && filled($value)) {
                $updates[$field] = $value;
            }
        }

        foreach (self::LEAD_ADDRESS_FIELDS as $field => $presentField) {
            $value = $data[$field] ?? $lead->{$field} ?? null;

            if (blank($customer->{$field}) && blank($customer->{$presentField}) && filled($value)) {
                $updates[$presentField] = $value;
            }
        }

        $assignedTo = $this->convertedCustomerAssignedTo($lead, $data);

        if (filled($assignedTo) && (array_key_exists('assigned_to', $data) || blank($customer->assigned_to))) {
            $updates['assigned_to'] = $assignedTo;
        }

        $metadata = (array) $customer->metadata;
        $convertedLeadIds = array_values(array_unique([
            ...((array) ($metadata['converted_lead_ids'] ?? [])),
            $lead->id,
        ]));

        $metadata = [
            ...$metadata,
            'created_from' => $metadata['created_from'] ?? 'crm_lead',
            'converted_lead_ids' => $convertedLeadIds,
            'last_converted_lead_id' => $lead->id,
            'last_converted_at' => now()->toISOString(),
            'last_converted_by' => $userId,
        ];

        $updates['metadata'] = $metadata;
        $this->customers->update($customer, $updates, $user);

        if ($portalEnabled) {
            $this->prepareCustomerPortalAccess($customer, [
                ...$data,
                'email' => $data['email'] ?? $customer->email ?? $lead->email,
                'portal_email' => $data['portal_email'] ?? $data['email'] ?? $customer->email ?? $lead->email,
            ], $user);
        }
    }

    private function convertedCustomerAssignedTo(CrmLead $lead, array $data): mixed
    {
        return filled($data['assigned_to'] ?? null)
            ? $data['assigned_to']
            : $lead->assigned_to;
    }

    private function normalizeConvertedCustomerNames(CrmLead $lead, array $data): array
    {
        $customerType = $data['customer_type'] ?? 'individual';

        if ($customerType === 'company') {
            $data['name'] = $data['company_name'] ?? $lead->company_name ?? $data['name'] ?? $lead->name;
            unset($data['first_name'], $data['last_name']);

            return $data;
        }

        $sourceName = trim((string) ($data['name'] ?? $lead->name ?? ''));
        // Do not infer a surname from an unstructured full name.
        $data['first_name'] = trim((string) ($data['first_name'] ?? $sourceName)) ?: null;
        $data['last_name'] = trim((string) ($data['last_name'] ?? '')) ?: null;
        $data['name'] = trim(implode(' ', array_filter([
            $data['first_name'],
            $data['last_name'],
        ]))) ?: $sourceName;

        return $data;
    }

    private function finalizeLeadConversion(CrmLead $lead, CrmCustomer $customer, ?int $userId): CrmCustomer
    {
        $lead->update([
            'customer_id' => $customer->id,
            'status' => 'converted',
            'converted_at' => now(),
            'updated_by' => $userId,
        ]);

        $this->linkSalesDocumentsToCustomer($lead->id, (int) $customer->id);

        return $customer->refresh();
    }

    public function linkSalesDocumentsToCustomer(int $leadId, int $customerId): void
    {
        $quotations = Quotation::query()->where('lead_id', $leadId);
        $proposals = Proposal::query()->where('lead_id', $leadId);
        $quotationIds = (clone $quotations)->pluck('id');
        $proposalIds = (clone $proposals)->pluck('id');

        $quotations->whereNull('customer_id')->update(['customer_id' => $customerId]);
        $proposals->whereNull('customer_id')->update(['customer_id' => $customerId]);

        $invoiceIds = Invoice::query()
            ->whereNull('customer_id')
            ->where(function ($query) use ($quotationIds, $proposalIds): void {
                $query->where(fn ($query) => $query->where('source_type', Quotation::MORPH_CLASS)->whereIn('source_id', $quotationIds))
                    ->orWhere(fn ($query) => $query->where('source_type', Proposal::MORPH_CLASS)->whereIn('source_id', $proposalIds));
            })
            ->pluck('id');

        Invoice::query()->whereKey($invoiceIds)->update(['customer_id' => $customerId]);
        PaymentTransaction::query()->whereIn('invoice_id', $invoiceIds)->whereNull('customer_id')->update(['customer_id' => $customerId]);
    }

    private function shouldSendPortalSetupEmail(array $data): bool
    {
        return array_key_exists('send_set_password_email', $data)
            ? (bool) $data['send_set_password_email']
            : true;
    }

    private function prepareCustomerPortalAccess(CrmCustomer $customer, array $data, ?User $user): void
    {
        $data['send_set_password_email'] = $this->shouldSendPortalSetupEmail($data);
        $portalUser = $this->customerPortal->provision($customer, $data, $user);

        if ($portalUser && $this->shouldSendPortalSetupEmail($data)) {
            DB::afterCommit(fn () => $this->customerPortal->sendSetupInvitation(
                $customer->fresh(),
                $portalUser->fresh(),
                $user,
            ));
        }
    }

    public function modelClass(string $entity): string
    {
        return self::ENTITY_MODELS[$entity] ?? throw new InvalidArgumentException('Unsupported CRM entity.');
    }

    public function find(string $entity, int|string $id): Model
    {
        $model = $this->modelClass($entity);
        $query = $model::query();

        if ($entity === 'follow-ups') {
            $query->with(['related', 'assignedStaff:id,name,email']);
        }

        if ($entity === 'setting-options') {
            $query->forModule('crm');
        }

        return $query->findOrFail($id);
    }

    public function authorizeRecordAccess(string $entity, Model $record, ?User $user, bool $allowAssignedFollowUpLead = false): void
    {
        $this->access->authorizeRecordAccess($entity, $record, $user, $allowAssignedFollowUpLead);
    }

    public function customerProfile(CrmCustomer $customer, ?User $user = null): array
    {
        return $this->customerProfiles->profile($customer, $user);
    }

    public function duplicateCustomers(CrmCustomer $customer, ?User $user = null)
    {
        return $this->customerProfiles->duplicates($customer, $user);
    }

    public function leadProfile(CrmLead $lead, ?User $user = null): array
    {
        return $this->leadProfiles->profile($lead, $user);
    }

    public function duplicateLeads(CrmLead $lead, ?User $user = null)
    {
        return $this->leadProfiles->duplicates($lead, $user);
    }

    public function checkLeadDuplicates(array $data, ?User $user = null): array
    {
        $leadMatches = $this->matchingLeadDuplicates($data, $user);
        $customerMatches = $this->matchingCustomerDuplicates($data, $user);

        return [
            'has_duplicates' => $leadMatches->isNotEmpty() || $customerMatches->isNotEmpty(),
            'matches' => [
                'leads' => $leadMatches->values(),
                'customers' => $customerMatches->values(),
            ],
            'summary' => [
                'lead_count' => $leadMatches->count(),
                'customer_count' => $customerMatches->count(),
                'checked_fields' => $this->duplicateCheckedFields($data),
            ],
        ];
    }

    private function applyEntityFilters($query, string $entity, array $filters): void
    {
        if (in_array($entity, ['notes', 'documents'], true)) {
            $relatedModel = self::RELATED_MODELS[$filters['related_entity'] ?? ''] ?? null;

            if ($relatedModel) {
                $query->whereIn('related_type', array_unique([(new $relatedModel)->getMorphClass(), $relatedModel]));

                if (filled($filters['related_id'] ?? null)) {
                    $query->where('related_id', (int) $filters['related_id']);
                }
            }

            if (filled($filters['date_from'] ?? null)) {
                $query->where('created_at', '>=', TimezoneDateTime::startOfDay($filters['date_from']));
            }

            if (filled($filters['date_to'] ?? null)) {
                $query->where('created_at', '<=', TimezoneDateTime::endOfDay($filters['date_to']));
            }
        }

        if ($entity === 'leads') {
            $this->applyLeadScopeFilter($query, (string) ($filters['lead_scope'] ?? 'all'));

            if (filled($filters['never_contacted'] ?? null)) {
                $query->whereNull('last_contacted_at');
            }
        }

        if ($entity === 'customers') {
            $this->applyLeadConvertedCustomerScope($query);
        }

        if ($entity === 'leads' && filled($filters['tag'] ?? null)) {
            $this->applyLeadTagFilter($query, (string) $filters['tag']);
        }

        if ($entity === 'leads' && filled($filters['interested_module'] ?? null)) {
            $query->interestedIn((string) $filters['interested_module']);
        }

        if ($entity === 'leads' && filled($filters['quality_rating'] ?? null)) {
            $query->where('quality_rating', $filters['quality_rating']);
        }

        if ($entity === 'leads' && filled($filters['min_score'] ?? null)) {
            $query->where('lead_score', '>=', (int) $filters['min_score']);
        }

        if ($entity === 'leads' && filled($filters['max_score'] ?? null)) {
            $query->where('lead_score', '<=', (int) $filters['max_score']);
        }

        if ($entity === 'leads' && filled($filters['closing_from'] ?? null)) {
            $query->whereDate('expected_closing_date', '>=', $filters['closing_from']);
        }

        if ($entity === 'leads' && filled($filters['closing_to'] ?? null)) {
            $query->whereDate('expected_closing_date', '<=', $filters['closing_to']);
        }

        if ($entity === 'leads' && filled($filters['date_from'] ?? null)) {
            $query->where('created_at', '>=', TimezoneDateTime::startOfDay($filters['date_from']));
        }

        if ($entity === 'leads' && filled($filters['date_to'] ?? null)) {
            $query->where('created_at', '<=', TimezoneDateTime::endOfDay($filters['date_to']));
        }

        $query->when($entity === 'leads' && filled($filters['follow_up_due'] ?? null), fn ($query) => $query
            ->whereNotNull('follow_up_at')
            ->where('follow_up_at', '<=', now()));

        if ($entity === 'leads') {
            $this->applyLeadFollowUpTimingFilter($query, (string) ($filters['follow_up_timing'] ?? ''));
        }

        if ($entity === 'follow-ups' && filled($filters['date'] ?? null)) {
            $query->whereBetween('follow_up_at', [TimezoneDateTime::startOfDay($filters['date']), TimezoneDateTime::endOfDay($filters['date'])]);
        }

        $this->applyFollowUpScopeFilter($query, $entity, (string) ($filters['follow_up_scope'] ?? ''));
    }

    private function applyLeadConvertedCustomerScope(Builder $query): void
    {
        $query->where(function (Builder $query): void {
            $query->where('metadata->created_from', 'crm_lead')
                ->orWhereNotNull('metadata->converted_from_lead_id')
                ->orWhereNotNull('metadata->last_converted_lead_id')
                ->orWhereHas('leads', function (Builder $query): void {
                    $query->whereNotNull('converted_at')
                        ->orWhereIn('status', ['converted', 'won']);
                });
        });
    }

    private function applyLeadTagFilter(Builder $query, string $tag): void
    {
        $tag = trim($tag);

        if ($tag === '') {
            return;
        }

        $labels = SettingOption::query()
            ->whereIn('module', ['global', 'crm'])
            ->where('group', 'tags')
            ->where('is_active', true)
            ->where(function (Builder $query) use ($tag): void {
                $query->where('key', $tag)
                    ->orWhere('name', $tag)
                    ->orWhere('id', is_numeric($tag) ? (int) $tag : 0);
            })
            ->get(['key', 'name'])
            ->flatMap(fn (SettingOption $option): array => [$option->key, $option->name])
            ->push($tag, str($tag)->headline()->toString())
            ->map(fn (mixed $value): string => trim((string) $value))
            ->filter()
            ->unique()
            ->values();

        $query->where(function (Builder $query) use ($labels): void {
            foreach ($labels as $index => $label) {
                $method = $index === 0 ? 'whereJsonContains' : 'orWhereJsonContains';
                $query->{$method}('tags', $label);
            }
        });
    }

    private function applyListOrdering(Builder $query, string $entity, array $filters): void
    {
        if ($entity === 'follow-ups' && in_array($filters['follow_up_scope'] ?? '', ['pending', 'today', 'overdue', 'upcoming'], true)) {
            $query->orderBy('follow_up_at')->orderBy('id');

            return;
        }

        if ($entity === 'leads' && filter_var($filters['pipeline_view'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            $query->orderBy('status')
                ->orderBy('sort_order')
                ->orderBy('id');

            return;
        }

        $query->latest('created_at');
    }

    public function nextLeadSortOrder(string $status): int
    {
        return ((int) CrmLead::query()->where('status', $status)->max('sort_order')) + 1;
    }

    private function leadFollowUpSummaryQuery(Builder $query, string $timing): Builder
    {
        return $this->applyLeadFollowUpTimingFilter($query, $timing);
    }

    private function applyLeadFollowUpTimingFilter(Builder $query, string $timing): Builder
    {
        if (! in_array($timing, self::LEAD_WORK_QUEUES, true)) {
            return $query;
        }

        $this->applyLeadScopeFilter($query, 'active');

        if ($timing === 'not_contacted') {
            $cutoff = now()->subDays(7);

            return $query->where(function (Builder $query) use ($cutoff): void {
                $query->where('last_contacted_at', '<=', $cutoff)
                    ->orWhere(function (Builder $query) use ($cutoff): void {
                        $query->whereNull('last_contacted_at')->where('created_at', '<=', $cutoff);
                    });
            });
        }

        if ($timing === 'no_follow_up') {
            return $query->whereDoesntHave('followUps', function (Builder $followUps): void {
                $this->followUpStatuses->scopeOngoing($followUps)->whereNotNull('follow_up_at');
            });
        }

        $todayStart = TimezoneDateTime::startOfDay();
        $tomorrowStart = TimezoneDateTime::startOfDay(now(business_timezone())->addDay()->toDateString());

        return $query->whereHas('followUps', function (Builder $followUps) use ($timing, $todayStart, $tomorrowStart): void {
            $this->followUpStatuses->scopeOngoing($followUps);

            if ($timing === 'overdue') {
                $followUps->where('follow_up_at', '<', now());
            } elseif ($timing === 'upcoming') {
                $this->settingsService->scopeUpcomingFollowUps($followUps);
            } else {
                $followUps->where('follow_up_at', '>=', $todayStart)
                    ->where('follow_up_at', '<', $tomorrowStart);
            }
        });
    }

    private function applyFollowUpScopeFilter($query, string $entity, string $scope): void
    {
        if ($entity !== 'follow-ups') {
            return;
        }

        match ($scope) {
            'pending' => $query->where('status', 'pending'),
            'today' => $this->followUpStatuses->scopeOngoing($query)
                ->where('follow_up_at', '>=', TimezoneDateTime::startOfDay())
                ->where('follow_up_at', '<', TimezoneDateTime::startOfDay(now(business_timezone())->addDay()->toDateString())),
            'overdue' => $this->followUpStatuses->scopeOngoing($query)
                ->whereNotNull('follow_up_at')
                ->where('follow_up_at', '<', now()),
            'upcoming' => $this->settingsService->scopeUpcomingFollowUps($this->followUpStatuses->scopeOngoing($query)),
            'assigned' => $query->whereNotNull('assigned_to'),
            default => null,
        };
    }

    private function applyLeadScopeFilter($query, string $scope): void
    {
        match ($scope) {
            'active' => $query->whereNull('converted_at')
                ->whereNotIn('status', ['converted', 'won', 'lost']),
            'converted' => $query->where(function ($query): void {
                $query->whereNotNull('converted_at')
                    ->orWhereIn('status', ['converted', 'won']);
            }),
            'lost' => $query->where('status', 'lost'),
            default => null,
        };
    }

    private function matchingLeadDuplicates(array $data, ?User $user)
    {
        if (! $this->hasDuplicateSearchValues($data)) {
            return collect();
        }

        $query = CrmLead::query();
        $this->access->scopeToVisibleRecords($query, 'leads', $user);

        return $query
            ->when(filled($data['id'] ?? null), fn ($query) => $query->whereKeyNot((int) $data['id']))
            ->where(function ($query) use ($data): void {
                $query
                    ->when(filled($data['email'] ?? null), fn ($query) => $query->orWhere('email', $data['email']))
                    ->when(filled($data['phone'] ?? null), fn ($query) => $query->orWhere('phone', $data['phone']))
                    ->when(filled($data['company_name'] ?? null) && filled($data['name'] ?? null), function ($query) use ($data): void {
                        $query->orWhere(function ($query) use ($data): void {
                            $query->where('company_name', $data['company_name'])
                                ->where('name', $data['name']);
                        });
                    });
            })
            ->latest()
            ->limit(8)
            ->get(['id', 'lead_code', 'name', 'company_name', 'email', 'phone', 'source', 'status', 'created_at'])
            ->map(fn (CrmLead $lead): array => [
                'id' => $lead->id,
                'code' => $lead->lead_code,
                'name' => $lead->name,
                'company_name' => $lead->company_name,
                'email' => $lead->email,
                'phone' => $lead->phone,
                'source' => $lead->source,
                'status' => $lead->status,
                'created_at' => $lead->created_at,
                'matched_fields' => $this->matchedLeadFields($lead, $data),
            ]);
    }

    private function matchingCustomerDuplicates(array $data, ?User $user)
    {
        if (! $this->hasDuplicateSearchValues($data)) {
            return collect();
        }

        $query = CrmCustomer::query();
        $this->access->scopeToVisibleRecords($query, 'customers', $user);

        return $query
            ->where(function ($query) use ($data): void {
                $query
                    ->when(filled($data['email'] ?? null), fn ($query) => $query->orWhere('email', $data['email']))
                    ->when(filled($data['phone'] ?? null), fn ($query) => $query->orWhere('phone', $data['phone']))
                    ->when(filled($data['company_name'] ?? null) && filled($data['name'] ?? null), function ($query) use ($data): void {
                        $query->orWhere(function ($query) use ($data): void {
                            $query->where('company_name', $data['company_name'])
                                ->where('name', $data['name']);
                        });
                    });
            })
            ->latest()
            ->limit(8)
            ->get(['id', 'customer_code', 'name', 'company_name', 'email', 'phone', 'status', 'created_at'])
            ->map(fn (CrmCustomer $customer): array => [
                'id' => $customer->id,
                'code' => $customer->customer_code,
                'name' => $customer->name,
                'company_name' => $customer->company_name,
                'email' => $customer->email,
                'phone' => $customer->phone,
                'status' => $customer->status,
                'created_at' => $customer->created_at,
                'matched_fields' => $this->matchedCustomerFields($customer, $data),
            ]);
    }

    private function hasDuplicateSearchValues(array $data): bool
    {
        return filled($data['email'] ?? null)
            || filled($data['phone'] ?? null)
            || (filled($data['company_name'] ?? null) && filled($data['name'] ?? null));
    }

    private function duplicateCheckedFields(array $data): array
    {
        $fields = collect(['email', 'phone'])
            ->filter(fn (string $field): bool => filled($data[$field] ?? null));

        if (filled($data['company_name'] ?? null) && filled($data['name'] ?? null)) {
            $fields->push('company_name', 'name');
        }

        return $fields->values()->all();
    }

    private function matchedLeadFields(CrmLead $lead, array $data): array
    {
        return $this->matchedContactFields($lead, $data);
    }

    private function matchedCustomerFields(CrmCustomer $customer, array $data): array
    {
        return $this->matchedContactFields($customer, $data);
    }

    private function matchedContactFields(Model $record, array $data): array
    {
        return collect(['email', 'phone', 'company_name', 'name'])
            ->filter(fn (string $field): bool => filled($data[$field] ?? null) && (string) $record->getAttribute($field) === (string) $data[$field])
            ->values()
            ->all();
    }

    private function normalizePayload(string $entity, array $data, ?User $user, bool $creating = true, ?Model $record = null): array
    {
        $dateTimeFields = match ($entity) {
            'customers' => ['last_activity_at', 'last_order_at'],
            'leads' => ['last_contacted_at', 'follow_up_at', 'converted_at', 'lost_at'],
            'follow-ups' => ['follow_up_at', 'next_follow_up_at', 'remind_at'],
            default => [],
        };
        $data = TimezoneDateTime::normalizeFields($data, $dateTimeFields, business_timezone());
        $userId = $user?->id;

        unset($data['_method']);
        $transferReason = $data['transfer_reason'] ?? null;
        unset($data['transfer_reason']);

        if ($creating) {
            $data['created_by'] = $data['created_by'] ?? $userId;
        }

        if ($entity === 'setting-options') {
            $data['module'] = 'crm';
            $data['key'] = $data['key'] ?? Str::slug((string) ($data['name'] ?? 'option'), '_');
        }

        if (in_array($entity, ['customers', 'leads', 'follow-ups', 'notes', 'setting-options'], true)) {
            $data['updated_by'] = $userId;
        }

        if ($creating && $entity === 'customers') {
            $data['customer_code'] = $data['customer_code'] ?? $this->nextCustomerCode();
            $data['customer_type'] = $data['customer_type'] ?? 'individual';
            $data['status'] = $data['status'] ?? 'active';
        }

        if ($creating && $entity === 'leads') {
            $data['lead_code'] = $data['lead_code'] ?? $this->nextLeadCode();
            $data['status'] = $data['status'] ?? $this->settingsService->value('general.default_lead_status', 'new');
            $data['sort_order'] = $data['sort_order'] ?? $this->nextLeadSortOrder((string) $data['status']);
            $data['assigned_to'] = $data['assigned_to'] ?? $this->leadAssignment->autoAssignLead();
            $data['metadata'] = [
                ...((array) ($data['metadata'] ?? [])),
                ...($transferReason ? ['initial_assignment_reason' => $transferReason] : []),
            ];
        }

        if ($entity === 'follow-ups') {
            $this->ensureFollowUpRelatedRecordIsVisible($data, $user, $record instanceof CrmFollowUp ? $record : null);

            $data = $this->normalizeFollowUpReminder($data, $creating);
        }

        if ($this->access->hasAssignedStaff($entity) && $userId && ! $user?->isSuperAdmin()) {
            $data['assigned_to'] = $userId;
        }

        if (isset($data['related_entity'])) {
            $data['related_type'] = $this->relatedMorphType($data['related_entity']) ?? $data['related_type'] ?? null;
            unset($data['related_entity']);
        }

        if ($entity === 'customers') {
            unset(
                $data['portal_email'],
                $data['portal_password'],
                $data['portal_password_confirmation'],
                $data['send_set_password_email']
            );
        }

        return $data;
    }

    private function nextCustomerCode(): string
    {
        return UniqueIdGenerator::generate(
            table: 'customers',
            column: 'customer_code',
            prefix: 'CUS-',
            length: 6,
        );
    }

    private function nextLeadCode(): string
    {
        return UniqueIdGenerator::generate(
            table: 'crm_leads',
            column: 'lead_code',
            prefix: 'LEAD-',
            length: 6,
            module: 'crm',
        );
    }

    private function uniqueZipEntryName(CrmDocument $document, array &$usedNames): string
    {
        $name = trim((string) ($document->original_name ?: basename((string) $document->path)));
        $extension = pathinfo($name, PATHINFO_EXTENSION);
        $baseName = pathinfo($name, PATHINFO_FILENAME) ?: 'document-'.$document->id;
        $safeBaseName = Str::slug($baseName) ?: 'document-'.$document->id;
        $safeExtension = $extension ? '.'.strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $extension)) : '';
        $candidate = $safeBaseName.$safeExtension;
        $counter = 2;

        while (isset($usedNames[$candidate])) {
            $candidate = $safeBaseName.'-'.$counter.$safeExtension;
            $counter++;
        }

        $usedNames[$candidate] = true;

        return $candidate;
    }

    private function relatedMorphType(string $relatedEntity): ?string
    {
        $model = self::RELATED_MODELS[$relatedEntity] ?? null;

        return $model ? (new $model)->getMorphClass() : null;
    }

    private function ensureFollowUpRelatedRecordIsVisible(array $data, ?User $user, ?CrmFollowUp $followUp = null): void
    {
        if ($followUp && ! array_intersect(['related_entity', 'related_type', 'related_id'], array_keys($data))) {
            return;
        }

        $relatedType = isset($data['related_entity'])
            ? $this->relatedMorphType($data['related_entity'])
            : ($data['related_type'] ?? $followUp?->related_type);
        $relatedId = (int) ($data['related_id'] ?? $followUp?->related_id ?? 0);
        $relatedEntity = null;

        foreach (self::RELATED_MODELS as $entity => $model) {
            if (in_array($relatedType, [(new $model)->getMorphClass(), $model], true)) {
                $relatedEntity = $entity;
                break;
            }
        }

        if (! $relatedEntity || $relatedId < 1) {
            throw ValidationException::withMessages([
                'related_id' => 'Select a valid related CRM record.',
            ]);
        }

        $model = self::RELATED_MODELS[$relatedEntity];

        if ($followUp
            && $relatedId === (int) $followUp->related_id
            && in_array($followUp->related_type, [(new $model)->getMorphClass(), $model], true)) {
            $this->access->authorizeRecordAccess('follow-ups', $followUp, $user);

            return;
        }

        $entity = $relatedEntity === 'customer' ? 'customers' : 'leads';
        $query = $model::query()->whereKey($relatedId);
        $this->access->scopeToVisibleRecords($query, $entity, $user);

        if (! $query->exists()) {
            throw ValidationException::withMessages([
                'related_id' => 'The selected related record is not available.',
            ]);
        }
    }

    private function ensureKnownLeadStatus(string $status): void
    {
        $stages = CrmPipelineStage::query()->where('entity_type', 'lead');
        $known = (clone $stages)->where('key', $status)->exists();

        if (! $known && ! (clone $stages)->exists()) {
            $known = in_array($status, ['new', 'contacted', 'qualified', 'proposal_sent', 'negotiation', 'converted', 'lost'], true);
        }

        if ($known) {
            return;
        }

        throw ValidationException::withMessages([
            'status' => 'Select a valid lead pipeline stage.',
        ]);
    }

    private function ensureActivePipelineStageData(array $data): void
    {
        $key = Str::lower((string) ($data['key'] ?? ''));

        if (in_array($key, ['converted', 'won', 'lost'], true) || (bool) ($data['is_won'] ?? false) || (bool) ($data['is_lost'] ?? false)) {
            throw ValidationException::withMessages([
                'stage' => 'Converted and Lost are fixed outcomes. Use an active pipeline stage instead.',
            ]);
        }
    }

    private function ensurePipelineStageIsEditable(CrmPipelineStage $stage): void
    {
        if (! $this->isFixedPipelineOutcome($stage)) {
            return;
        }

        throw ValidationException::withMessages([
            'stage' => 'Converted and Lost are fixed outcomes and cannot be edited or deleted.',
        ]);
    }

    private function isFixedPipelineOutcome(CrmPipelineStage $stage): bool
    {
        return $stage->is_won
            || $stage->is_lost
            || in_array(Str::lower((string) $stage->key), ['converted', 'won', 'lost'], true);
    }

    private function syncPipelineStageFlags(CrmPipelineStage $stage): void
    {
        if ($stage->is_won && $stage->is_lost) {
            $stage->forceFill(['is_lost' => false])->save();
        }

        if (! $stage->is_default) {
            return;
        }

        CrmPipelineStage::query()
            ->where('entity_type', $stage->entity_type)
            ->whereKeyNot($stage->getKey())
            ->update(['is_default' => false]);
    }

    public function syncImportedLeadFollowUp(CrmLead $lead, mixed $previousFollowUpAt, ?int $userId): void
    {
        if (! $lead->follow_up_at) {
            return;
        }

        $query = $this->followUpStatuses->scopeOngoing(CrmFollowUp::query()
            ->where('related_type', $lead->getMorphClass())
            ->where('related_id', $lead->id)
            ->whereNull('completed_at'));
        $followUp = (clone $query)->where('follow_up_at', $lead->follow_up_at)->lockForUpdate()->first();
        if ($followUp) {
            return;
        }

        $followUp = $previousFollowUpAt
            ? $query->where('follow_up_at', $previousFollowUpAt)->lockForUpdate()->first()
            : null;
        if (! $followUp) {
            $this->createInitialFollowUpFromLead($lead, $userId);

            return;
        }

        $followUp->update([
            'follow_up_at' => $lead->follow_up_at,
            'remind_at' => $followUp->remind_at
                ? $this->defaultReminderAt($lead->follow_up_at, $this->normalizeReminderOffset($followUp->reminder_offset_minutes))
                : null,
            'reminder_sent_at' => null,
            'assigned_to' => $lead->assigned_to,
            'updated_by' => $userId,
        ]);
    }

    private function createInitialFollowUpFromLead(CrmLead $lead, ?int $userId): void
    {
        if (! $lead->follow_up_at) {
            return;
        }

        $sendReminder = $this->settingsService->followUpRemindersEnabled();
        $reminderOffset = $this->settingsService->followUpReminderOffsetMinutes();

        CrmFollowUp::query()->create([
            'follow_up_type' => 'follow-up',
            'related_type' => $lead->getMorphClass(),
            'related_id' => $lead->id,
            'follow_up_at' => $lead->follow_up_at,
            'status' => 'pending',
            'remind_at' => $sendReminder ? $this->defaultReminderAt($lead->follow_up_at, $reminderOffset) : null,
            'reminder_offset_minutes' => $sendReminder ? $reminderOffset : null,
            'reminder_channels' => $sendReminder ? $this->defaultReminderChannels() : [],
            'assigned_to' => $lead->assigned_to,
            'created_by' => $userId,
            'updated_by' => $userId,
            'metadata' => [
                'automation' => 'created_from_lead_follow_up_at',
                'lead_id' => $lead->id,
            ],
        ]);
    }

    private function syncLeadFromFollowUp(CrmFollowUp $followUp, ?int $userId, ?int $nextAssignedTo = null, ?string $nextPurpose = null): void
    {
        $lead = $this->leadForFollowUp($followUp);

        if (! $lead) {
            return;
        }

        $this->createNextFollowUp($followUp, $lead, $userId, $nextAssignedTo, $nextPurpose);

        $nextFollowUpAt = $this->nextLeadFollowUpAt($lead);
        $updates = [
            'follow_up_at' => $nextFollowUpAt,
            'updated_by' => $userId,
        ];

        if ($this->followUpHasContactResult($followUp)) {
            $updates['last_contacted_at'] = $followUp->completed_at ?? now();
        }

        if (! $lead->assigned_to && $followUp->assigned_to) {
            $updates['assigned_to'] = $followUp->assigned_to;
        }

        $lead->forceFill($updates)->save();
    }

    private function createNextFollowUp(CrmFollowUp $followUp, CrmLead $lead, ?int $userId, ?int $nextAssignedTo = null, ?string $nextPurpose = null): void
    {
        if (! $followUp->next_follow_up_at) {
            return;
        }

        $metadata = (array) $followUp->metadata;

        if (! empty($metadata['next_follow_up_id'])) {
            return;
        }

        $sendReminder = $followUp->remind_at !== null;
        $reminderOffset = $followUp->reminder_offset_minutes ?: $this->settingsService->followUpReminderOffsetMinutes();

        $nextFollowUp = CrmFollowUp::query()->create([
            'follow_up_type' => $followUp->follow_up_type,
            'related_type' => $lead->getMorphClass(),
            'related_id' => $lead->id,
            'follow_up_at' => $followUp->next_follow_up_at,
            'description' => $nextPurpose,
            'status' => 'pending',
            'remind_at' => $sendReminder ? $this->defaultReminderAt($followUp->next_follow_up_at, $reminderOffset) : null,
            'reminder_offset_minutes' => $sendReminder ? $reminderOffset : null,
            'reminder_channels' => $sendReminder ? $this->normalizeReminderChannels($followUp->reminder_channels ?? []) : [],
            'assigned_to' => $nextAssignedTo ?: $followUp->assigned_to ?: $lead->assigned_to,
            'created_by' => $userId,
            'updated_by' => $userId,
            'metadata' => [
                'automation' => 'created_from_next_follow_up_at',
                'previous_follow_up_id' => $followUp->id,
            ],
        ]);

        $followUp->forceFill([
            'metadata' => [
                ...$metadata,
                'next_follow_up_id' => $nextFollowUp->id,
            ],
        ])->save();

        if ($nextFollowUp->assigned_to) {
            $this->followUpAssignments->send($nextFollowUp, $lead, (int) $nextFollowUp->assigned_to, $userId);
        }
    }

    private function leadForFollowUp(CrmFollowUp $followUp): ?CrmLead
    {
        $leadTypes = [
            (new CrmLead)->getMorphClass(),
            CrmLead::class,
        ];

        if (! in_array($followUp->related_type, $leadTypes, true)) {
            return null;
        }

        return CrmLead::query()->find($followUp->related_id);
    }

    private function nextLeadFollowUpAt(CrmLead $lead): mixed
    {
        return CrmFollowUp::query()
            ->where('related_id', $lead->id)
            ->whereIn('related_type', [(new CrmLead)->getMorphClass(), CrmLead::class])
            ->whereNotNull('follow_up_at')
            ->where('follow_up_at', '>=', now())
            ->whereNotIn('status', $this->followUpStatuses->finalStatuses())
            ->orderBy('follow_up_at')
            ->value('follow_up_at');
    }

    private function followUpHasContactResult(CrmFollowUp $followUp): bool
    {
        return $this->followUpStatuses->recordsContact($followUp->status);
    }

    private function prepareFollowUpOutcomeData(?CrmFollowUp $followUp, array $data): array
    {
        if (! array_key_exists('status', $data)) {
            return $data;
        }

        $isResolved = $this->followUpStatuses->isFinal((string) $data['status']);

        if ($isResolved && ! $followUp?->completed_at) {
            $data['completed_at'] = now();
        } elseif (! $isResolved) {
            $data['completed_at'] = null;
        }

        return $data;
    }

    private function normalizeFollowUpReminder(array $data, bool $creating): array
    {
        $hasSendReminder = array_key_exists('send_reminder', $data);
        $sendReminder = $hasSendReminder ? (bool) $data['send_reminder'] : ($creating && $this->settingsService->followUpRemindersEnabled());
        unset($data['send_reminder']);

        if (! $sendReminder) {
            $data['remind_at'] = null;
            $data['reminder_offset_minutes'] = null;
            $data['reminder_channels'] = [];

            return $data;
        }

        $offset = $this->normalizeReminderOffset($data['reminder_offset_minutes'] ?? $this->settingsService->followUpReminderOffsetMinutes());
        $channels = array_key_exists('reminder_channels', $data)
            ? $data['reminder_channels']
            : $this->defaultReminderChannels();

        $data['reminder_offset_minutes'] = $offset;
        $data['reminder_channels'] = $this->normalizeReminderChannels($channels);

        if (! empty($data['follow_up_at'])) {
            $data['remind_at'] = $this->defaultReminderAt($data['follow_up_at'], $offset);
        } elseif ($creating && empty($data['remind_at'])) {
            $data['remind_at'] = null;
        }

        return $data;
    }

    private function followUpReminderChanged(CrmFollowUp $followUp, array $data): bool
    {
        foreach (['follow_up_at', 'remind_at', 'reminder_offset_minutes'] as $field) {
            if (! array_key_exists($field, $data)) {
                continue;
            }

            $current = $followUp->{$field};
            $next = $data[$field];

            if ($current instanceof Carbon) {
                $current = $current->toDateTimeString();
            }

            if ($next instanceof Carbon) {
                $next = $next->toDateTimeString();
            }

            if (str_ends_with($field, '_at') && filled($next)) {
                $next = Carbon::parse($next)->toDateTimeString();
            }

            if ((string) $current !== (string) $next) {
                return true;
            }
        }

        if (array_key_exists('reminder_channels', $data)) {
            return $this->normalizeReminderChannels($followUp->reminder_channels ?? []) !== $this->normalizeReminderChannels($data['reminder_channels'] ?? []);
        }

        return false;
    }

    private function normalizeReminderOffset(mixed $offset): int
    {
        $offset = (int) ($offset ?: $this->settingsService->followUpReminderOffsetMinutes());

        return max(1, min($offset, 10080));
    }

    private function normalizeReminderChannels(mixed $channels): array
    {
        if (is_string($channels)) {
            $channels = [$channels];
        }

        if (! is_array($channels)) {
            return [];
        }

        return $this->settingsService->normalizeFollowUpReminderChannels($channels);
    }

    private function defaultReminderChannels(): array
    {
        return $this->settingsService->followUpReminderChannels();
    }

    private function defaultReminderAt(mixed $followUpAt, int $offsetMinutes = 60): ?Carbon
    {
        if (blank($followUpAt)) {
            return null;
        }

        return Carbon::parse($followUpAt)->subMinutes($this->normalizeReminderOffset($offsetMinutes));
    }
}
