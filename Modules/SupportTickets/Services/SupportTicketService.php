<?php

namespace Modules\SupportTickets\Services;

use App\Models\Customer;
use App\Models\InboxItemRead;
use App\Models\Media;
use App\Services\Inbox\InboxReadService;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Models\SupportTicketReply;

class SupportTicketService
{
    public function __construct(
        private readonly SupportTicketSettingsService $settings,
        private readonly SupportTicketAssignmentService $assignment,
        private readonly SupportTicketActivityService $activities,
        private readonly SupportTicketNotificationService $notifications,
        private readonly SupportTicketAttachmentService $attachmentFiles,
        private readonly SupportTicketInboxBridge $inbox,
        private readonly InboxReadService $reads,
    ) {}

    public function list(array $filters, $user): LengthAwarePaginator
    {
        return $this->filteredQuery($filters, $user)
            ->with(['category', 'assignee', 'assignees', 'customer'])
            ->withCount('replies')
            ->latest()
            ->paginate(
                perPage: min(100, max(5, (int) ($filters['per_page'] ?? 15))),
                page: (int) ($filters['page'] ?? 1),
            );
    }

    public function statusCounts(array $filters, $user): array
    {
        unset($filters['status'], $filters['page'], $filters['per_page']);

        $counts = $this->filteredQuery($filters, $user)
            ->select('status')
            ->selectRaw('COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status')
            ->map(fn ($count): int => (int) $count)
            ->all();

        return array_replace([
            'open' => 0,
            'in_progress' => 0,
            'awaiting_response' => 0,
            'pending' => 0,
            'resolved' => 0,
            'closed' => 0,
        ], $counts);
    }

    public function formOptions(): array
    {
        return [
            'default_priority' => (string) $this->settings->value('general.default_priority', 'medium'),
            'reply_attachment_limits' => [
                'allowed_extensions' => $this->attachmentFiles->allowedExtensions(),
                'max_files' => SupportTicketAttachmentService::MAX_FILES_PER_ACTION,
                'max_file_mb' => $this->attachmentFiles->maxFileMb(),
            ],
        ];
    }

    public function find(int $id, $user): SupportTicket
    {
        return SupportTicket::query()
            ->visibleTo($user)
            ->with(['category', 'assignee', 'assignees', 'customer', 'ticketAttachments'])
            ->findOrFail($id);
    }

    public function replies(SupportTicket $ticket, int $perPage, $user): LengthAwarePaginator
    {
        $this->reads->markRead((int) $ticket->inbox_item_id, (int) $user->id);

        $replies = $ticket->replies()
            ->reorder()
            ->with('author', 'attachments')
            ->latest('id')
            ->paginate(min(50, max(10, $perPage)));
        $receipts = $ticket->readReceipts()->with('user:id,name')->get();
        $collection = $replies->getCollection()->reverse()->values();

        $collection->each(function (SupportTicketReply $reply) use ($receipts): void {
            $seenBy = $reply->author_type === 'customer' && $reply->inbox_message_id
                ? $receipts
                    ->filter(fn (InboxItemRead $receipt): bool => (int) $receipt->last_read_message_id >= (int) $reply->inbox_message_id
                    )
                    ->map(fn (InboxItemRead $receipt): array => [
                        'id' => $receipt->user_id,
                        'name' => $receipt->user?->name ?? 'Staff',
                        'read_at' => $receipt->read_at?->toISOString(),
                    ])
                    ->values()
                    ->all()
                : [];
            $reply->setAttribute('staff_seen_by', $seenBy);
        });

        $replies->setCollection($collection);

        return $replies;
    }

    public function activity(SupportTicket $ticket, int $perPage): LengthAwarePaginator
    {
        return $ticket->allActivityLogs()
            ->with('user.roles')
            ->latest('id')
            ->paginate(min(100, max(10, $perPage)));
    }

    public function create(array $data, $user): SupportTicket
    {
        $data = TimezoneDateTime::normalizeFields($data, ['due_at']);
        $data = $this->withTrustedCustomerSnapshot($data);
        $ticket = DB::transaction(function () use ($data, $user): SupportTicket {
            $priority = ($data['priority'] ?? null) ?: $this->settings->value('general.default_priority', 'medium');
            $assigneeIds = $this->assigneeIds($data);
            unset($data['assignee_ids']);

            if ($assigneeIds === []) {
                $automaticAssignee = $this->assignment->autoAssign();
                $assigneeIds = $automaticAssignee ? [(int) $automaticAssignee] : [];
            }

            $data['priority'] = $priority;
            $data['status'] = $data['status'] ?? 'open';
            $data['source'] = $data['source'] ?? 'manual';
            $data['created_by'] = $user->id;
            $data['ticket_number'] = $this->nextTicketNumber();
            $data['assigned_to'] = $assigneeIds[0] ?? null;

            if ($this->settings->value('automation.set_sla_due_date', true)) {
                $startedAt = now();
                $firstResponseHours = (int) $this->settings->value("sla.{$priority}.first_response_hours", 12);
                $resolutionHours = (int) $this->settings->value("sla.{$priority}.resolution_hours", 48);
                $data['first_response_due_at'] = $startedAt->copy()->addHours(max(1, $firstResponseHours));
                $data['due_at'] = ($data['due_at'] ?? null) ?: $startedAt->copy()->addHours(max(1, $resolutionHours));
            }

            $ticket = SupportTicket::create($data);
            $this->inbox->ensure($ticket);
            $this->syncAssignees($ticket, $assigneeIds, $user->id);

            return $ticket->load(['category', 'assignee', 'assignees', 'customer']);
        });

        $this->activities->record(
            ticket: $ticket,
            type: 'ticket_created',
            title: 'Support ticket created',
            description: "{$ticket->ticket_number} was created with {$ticket->priority} priority.",
            userId: $user->id,
            newValues: $this->auditValues($ticket),
        );
        $this->notifications->ticketCreated($ticket, $user->id);

        return $ticket;
    }

    public function update(SupportTicket $ticket, array $data, $user): SupportTicket
    {
        $data = TimezoneDateTime::normalizeFields($data, ['due_at']);
        $data = $this->withTrustedCustomerSnapshot($data);
        $oldValues = $this->auditValues($ticket);
        $oldAssigneeIds = $ticket->assignees()->pluck('users.id')->map(fn ($id): int => (int) $id)->all();
        $syncAssignees = array_key_exists('assignee_ids', $data) || array_key_exists('assigned_to', $data);
        $assigneeIds = $this->assigneeIds($data);
        unset($data['assignee_ids']);
        if ($syncAssignees) {
            $data['assigned_to'] = $assigneeIds[0] ?? null;
        }
        $data['updated_by'] = $user->id;

        DB::transaction(function () use ($ticket, $data, $syncAssignees, $assigneeIds, $user): void {
            $ticket->update($data);
            if ($syncAssignees) {
                $this->syncAssignees($ticket, $assigneeIds, $user->id);
            }
        });
        $updated = $ticket->fresh(['category', 'assignee', 'assignees', 'customer']);
        $this->inbox->ensure($updated);

        $this->activities->record(
            ticket: $updated,
            type: 'ticket_updated',
            title: 'Support ticket updated',
            description: "{$updated->ticket_number} details were updated.",
            userId: $user->id,
            oldValues: $oldValues,
            newValues: $this->auditValues($updated),
        );

        $newAssigneeIds = $updated->assignees->pluck('id')->map(fn ($id): int => (int) $id)->all();
        $addedAssignees = array_values(array_diff($newAssigneeIds, $oldAssigneeIds));
        if ($addedAssignees !== []) {
            $this->notifications->assigned($updated, $addedAssignees, $user->id);
        }

        return $updated;
    }

    public function delete(SupportTicket $ticket, $user = null): void
    {
        $this->activities->record(
            ticket: $ticket,
            type: 'ticket_deleted',
            title: 'Support ticket deleted',
            description: "{$ticket->ticket_number} was deleted.",
            userId: $user?->id,
            oldValues: $this->auditValues($ticket),
        );
        $this->inbox->delete($ticket);
        $ticket->delete();
    }

    public function changeStatus(SupportTicket $ticket, string $status, $user): SupportTicket
    {
        $oldStatus = $ticket->status;
        $updated = DB::transaction(function () use ($ticket, $status, $user): SupportTicket {
            $now = now();
            $updates = ['status' => $status, 'updated_by' => $user->id];

            if (in_array($status, ['resolved', 'closed'], true) && ! $ticket->resolved_at) {
                $updates['resolved_at'] = $now;
            }
            if ($status === 'closed' && ! $ticket->closed_at) {
                $updates['closed_at'] = $now;
            }
            if (! in_array($status, ['resolved', 'closed'], true)) {
                $updates['resolved_at'] = null;
                $updates['closed_at'] = null;
            }

            $ticket->update($updates);

            $statusReply = SupportTicketReply::create([
                'ticket_id' => $ticket->id,
                'message' => "Status changed to **{$status}**.",
                'type' => 'status_change',
                'is_internal' => true,
                'author_id' => $user->id,
                'author_name' => $user->name,
                'author_type' => 'staff',
            ]);
            $this->inbox->mirrorReply($ticket, $statusReply);

            return $ticket->fresh(['category', 'assignee', 'customer']);
        });

        $this->activities->record(
            ticket: $updated,
            type: 'status_changed',
            title: 'Ticket status changed',
            description: "Status changed from {$oldStatus} to {$status}.",
            userId: $user->id,
            oldValues: ['status' => $oldStatus],
            newValues: ['status' => $status],
        );
        $this->notifications->statusChanged($updated, $status, $user->id);
        $this->inbox->ensure($updated);

        return $updated;
    }

    public function assign(SupportTicket $ticket, array $userIds, $user): SupportTicket
    {
        $oldAssigneeIds = $ticket->assignees()->pluck('users.id')->map(fn ($id): int => (int) $id)->all();
        $userIds = collect($userIds)->map(fn ($id): int => (int) $id)->filter()->unique()->values()->all();

        DB::transaction(function () use ($ticket, $userIds, $user): void {
            $ticket->update(['assigned_to' => $userIds[0] ?? null, 'updated_by' => $user->id]);
            $this->syncAssignees($ticket, $userIds, $user->id);
        });
        $updated = $ticket->fresh(['assignee', 'assignees', 'customer']);
        $names = $updated->assignees->pluck('name')->join(', ');

        $this->activities->record(
            ticket: $updated,
            type: 'ticket_assigned',
            title: $userIds !== [] ? 'Ticket assignment updated' : 'Ticket unassigned',
            description: $userIds !== []
                ? "{$updated->ticket_number} was assigned to {$names}."
                : "{$updated->ticket_number} was unassigned.",
            userId: $user->id,
            oldValues: ['assignee_ids' => $oldAssigneeIds],
            newValues: ['assignee_ids' => $userIds],
        );
        $addedAssignees = array_values(array_diff($userIds, $oldAssigneeIds));
        if ($addedAssignees !== []) {
            $this->notifications->assigned($updated, $addedAssignees, $user->id);
        }

        $this->inbox->ensure($updated);

        return $updated;
    }

    public function bulkAction(array $payload, $user): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $tickets = SupportTicket::query()->visibleTo($user)->whereKey($ids)->get();
        $processed = 0;

        foreach ($tickets as $ticket) {
            if ($payload['action'] === 'delete_resolved') {
                if (! in_array($ticket->status, ['resolved', 'closed'], true)) {
                    continue;
                }
                $this->delete($ticket, $user);
            } else {
                $this->changeStatus($ticket, $payload['values']['status'], $user);
            }
            $processed++;
        }

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function addReply(SupportTicket $ticket, array $data, $user, array $files = []): SupportTicketReply
    {
        abort_unless($ticket->canReply($user), 403, 'Only the ticket creator, assigned staff, permitted staff, or a Super Admin can reply.');
        $isInternal = (bool) ($data['is_internal'] ?? false);
        $reply = DB::transaction(function () use ($ticket, $data, $user, $isInternal, $files): SupportTicketReply {
            $reply = SupportTicketReply::create([
                'inbox_message_id' => $data['_inbox_message_id'] ?? null,
                'ticket_id' => $ticket->id,
                'message' => $data['message'] ?? '',
                'type' => $data['type'] ?? ($isInternal ? 'note' : 'reply'),
                'is_internal' => $isInternal,
                'author_id' => $user->id,
                'author_name' => $user->name,
                'author_type' => 'staff',
            ]);

            if (! $isInternal && ! $ticket->first_response_at) {
                $ticket->update(['first_response_at' => now()]);
            }

            if (! $isInternal && $ticket->status === 'open' && $this->settings->value('automation.start_progress_on_staff_reply', true)) {
                $ticket->update(['status' => 'in_progress', 'updated_by' => $user->id]);
            }

            $this->attachmentFiles->store($ticket, $files, $user, $reply);

            return $reply->load('attachments');
        });

        $updatedTicket = $ticket->fresh(['customer']);
        $this->inbox->mirrorReply($updatedTicket, $reply);
        $this->activities->record(
            ticket: $updatedTicket,
            type: $isInternal ? 'internal_note_added' : 'reply_added',
            title: $isInternal ? 'Internal note added' : 'Staff reply added',
            description: $isInternal ? 'A private staff note was added.' : 'A reply was sent to the customer.',
            userId: $user->id,
            data: ['reply_id' => $reply->id, 'is_internal' => $isInternal, 'attachment_count' => count($files)],
        );
        $this->notifications->staffReplyAdded($updatedTicket, $reply->message, $isInternal, $user->id);

        return $reply->load('attachments');
    }

    public function updateReply(
        SupportTicket $ticket,
        SupportTicketReply $reply,
        array $data,
        $user,
        array $files = [],
        array $removeAttachmentIds = [],
        bool $syncInbox = true,
    ): SupportTicketReply {
        abort_unless($reply->ticket_id === $ticket->id, 404);
        abort_unless($ticket->canReply($user), 403, 'Only the ticket creator, assigned staff, permitted staff, or a Super Admin can manage replies.');
        abort_unless($reply->author_type === 'staff' && ($user->isSuperAdmin() || $reply->author_id === $user->id), 403);

        $oldValues = [
            'is_internal' => $reply->is_internal,
            'attachment_ids' => $reply->attachments()->pluck('id')->all(),
        ];

        DB::transaction(function () use ($ticket, $reply, $data, $user, $files, $removeAttachmentIds): void {
            $reply->update([
                'message' => $data['message'] ?? '',
                'is_internal' => (bool) ($data['is_internal'] ?? $reply->is_internal),
            ]);

            $attachmentsToRemove = $reply->attachments()->whereKey($removeAttachmentIds)->get();
            abort_unless($attachmentsToRemove->count() === count(array_unique($removeAttachmentIds)), 422, 'One or more attachments do not belong to this reply.');

            foreach ($attachmentsToRemove as $attachment) {
                $this->attachmentFiles->delete($attachment);
            }

            $this->attachmentFiles->store($ticket, $files, $user, $reply);
        });

        $updated = $reply->fresh('attachments');
        if ($syncInbox) {
            $this->inbox->updateReply($updated);
        }
        $this->activities->record(
            ticket: $ticket,
            type: 'reply_updated',
            title: 'Ticket reply updated',
            description: 'A ticket reply, internal note, or its attachments were edited.',
            userId: $user->id,
            data: [
                'reply_id' => $reply->id,
                'attachments_added' => count($files),
                'attachments_removed' => count($removeAttachmentIds),
            ],
            oldValues: $oldValues,
            newValues: [
                'is_internal' => $updated->is_internal,
                'attachment_ids' => $updated->attachments->pluck('id')->all(),
            ],
        );

        return $updated;
    }

    public function deleteReply(SupportTicket $ticket, SupportTicketReply $reply, $user, bool $syncInbox = true): void
    {
        abort_unless($reply->ticket_id === $ticket->id, 404);
        abort_unless($ticket->canReply($user), 403, 'Only the ticket creator, assigned staff, permitted staff, or a Super Admin can manage replies.');
        abort_unless($reply->author_type === 'staff' && ($user->isSuperAdmin() || $reply->author_id === $user->id), 403);

        $replyId = $reply->id;
        foreach ($reply->attachments()->get() as $attachment) {
            $this->attachmentFiles->delete($attachment);
        }
        if ($syncInbox) {
            $this->inbox->deleteReply($reply);
        }
        $reply->delete();

        $this->activities->record(
            ticket: $ticket,
            type: 'reply_deleted',
            title: 'Ticket reply deleted',
            description: 'A ticket reply or internal note was deleted.',
            userId: $user->id,
            data: ['reply_id' => $replyId],
        );
    }

    public function attachMedia(SupportTicket $ticket, array $mediaIds, $user)
    {
        $maxBytes = max(1, (int) $this->settings->value('general.max_file_mb', 5)) * 1024 * 1024;
        $mediaItems = Media::query()->whereKey($mediaIds)->get();

        if ($mediaItems->count() !== count(array_unique($mediaIds))) {
            throw ValidationException::withMessages(['media_ids' => 'One or more selected files no longer exist.']);
        }

        $oversized = $mediaItems->first(fn (Media $media): bool => (int) ($media->size_bytes ?: $media->size) > $maxBytes);
        if ($oversized) {
            throw ValidationException::withMessages([
                'media_ids' => "{$oversized->original_name} exceeds the configured attachment size limit.",
            ]);
        }

        DB::transaction(function () use ($ticket, $mediaItems, $user): void {
            foreach ($mediaItems as $media) {
                SupportTicketAttachment::firstOrCreate(
                    ['ticket_id' => $ticket->id, 'reply_id' => null, 'file_path' => $media->url],
                    [
                        'file_name' => $media->original_name ?: $media->filename,
                        'file_type' => $media->mime_type,
                        'file_size' => $media->size_bytes ?: $media->size,
                        'uploaded_by' => $user->id,
                    ],
                );
            }
        });

        $this->activities->record(
            ticket: $ticket,
            type: 'attachments_added',
            title: 'Ticket attachments added',
            description: $mediaItems->count().' attachment(s) were added.',
            userId: $user->id,
            data: ['file_names' => $mediaItems->pluck('original_name')->filter()->values()->all()],
        );

        $this->inbox->ensure($ticket->refresh());

        return $ticket->ticketAttachments()->get();
    }

    public function removeAttachment(SupportTicket $ticket, SupportTicketAttachment $attachment): void
    {
        abort_unless($attachment->ticket_id === $ticket->id, 404);
        $fileName = $attachment->file_name;
        $this->attachmentFiles->delete($attachment);
        $this->inbox->ensure($ticket->refresh());
        $this->activities->record(
            ticket: $ticket,
            type: 'attachment_removed',
            title: 'Ticket attachment removed',
            description: 'An attachment was removed.',
            userId: auth()->id(),
            data: ['file_name' => $fileName],
        );
    }

    private function assigneeIds(array $data): array
    {
        $ids = $data['assignee_ids'] ?? [];
        if ($ids === [] && ! empty($data['assigned_to'])) {
            $ids = [$data['assigned_to']];
        }

        return collect($ids)
            ->map(fn ($id): int => (int) $id)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function syncAssignees(SupportTicket $ticket, array $userIds, int $assignedBy): void
    {
        $ticket->assignees()->sync(collect($userIds)->mapWithKeys(
            fn (int $userId): array => [$userId => ['assigned_by' => $assignedBy]],
        )->all());
    }

    private function withTrustedCustomerSnapshot(array $data): array
    {
        if (empty($data['customer_id'])) {
            return $data;
        }

        $customer = Customer::query()->findOrFail((int) $data['customer_id']);
        $data['customer_name'] = $customer->name;
        $data['customer_email'] = $customer->email;
        $data['customer_phone'] = $customer->phone;
        $data['customer_address'] = $customer->billingAddress();

        return $data;
    }

    private function filteredQuery(array $filters, $user): Builder
    {
        $query = SupportTicket::query()->visibleTo($user);

        if (($filters['scope'] ?? null) === 'my') {
            $query->where(function (Builder $builder) use ($user): void {
                $builder->where('created_by', $user->id)
                    ->orWhere('assigned_to', $user->id)
                    ->orWhereHas('assignees', fn (Builder $assignees) => $assignees->whereKey($user->id));
            });
        }
        if (! empty($filters['search'])) {
            $search = $filters['search'];
            $query->where(fn (Builder $builder): Builder => $builder
                ->where('subject', 'like', "%{$search}%")
                ->orWhere('ticket_number', 'like', "%{$search}%")
                ->orWhere('customer_name', 'like', "%{$search}%")
                ->orWhere('customer_email', 'like', "%{$search}%"));
        }
        if (! empty($filters['status'])) {
            match ($filters['status']) {
                'active' => $query->whereIn('status', ['open', 'in_progress', 'awaiting_response']),
                'completed' => $query->whereIn('status', ['resolved', 'closed']),
                default => $query->where('status', $filters['status']),
            };
        }
        if (! empty($filters['priority'])) {
            $query->where('priority', $filters['priority']);
        }
        if (! empty($filters['module'])) {
            $query->where('module', $filters['module']);
        }
        if (! empty($filters['category'])) {
            $query->where('category_id', $filters['category']);
        }
        if (! empty($filters['assigned_to'])) {
            $query->whereHas('assignees', fn (Builder $builder): Builder => $builder->whereKey($filters['assigned_to']));
        }
        if (! empty($filters['date_from'])) {
            $query->where('created_at', '>=', TimezoneDateTime::startOfDay($filters['date_from']));
        }
        if (! empty($filters['date_to'])) {
            $query->where('created_at', '<=', TimezoneDateTime::endOfDay($filters['date_to']));
        }

        return $query;
    }

    private function auditValues(SupportTicket $ticket): array
    {
        return $ticket->only([
            'subject', 'category_id', 'priority', 'status', 'module', 'related_type',
            'order_ref', 'customer_id', 'assigned_to', 'first_response_due_at', 'due_at',
        ]);
    }

    private function nextTicketNumber(): string
    {
        $prefix = strtoupper((string) $this->settings->value('general.ticket_prefix', 'TKT'));

        do {
            $number = $prefix.'-'.now()->format('ymd').'-'.strtoupper(Str::random(5));
        } while (SupportTicket::withTrashed()->where('ticket_number', $number)->exists());

        return $number;
    }
}
