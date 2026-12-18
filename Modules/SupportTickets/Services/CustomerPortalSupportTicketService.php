<?php

namespace Modules\SupportTickets\Services;

use App\Models\Customer;
use App\Models\User;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketAttachment;
use Modules\SupportTickets\Models\SupportTicketCategory;
use Modules\SupportTickets\Models\SupportTicketReply;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CustomerPortalSupportTicketService
{
    public function __construct(
        private readonly SupportTicketService $tickets,
        private readonly SupportTicketSettingsService $settings,
        private readonly SupportTicketActivityService $activities,
        private readonly SupportTicketNotificationService $notifications,
        private readonly SupportTicketAttachmentService $attachments,
        private readonly SupportTicketInboxBridge $inbox,
    ) {}

    public function list(User $user, array $filters): LengthAwarePaginator
    {
        $customer = $this->customer($user);

        return SupportTicket::query()
            ->where('customer_id', $customer->id)
            ->with(['category', 'assignee'])
            ->withCount('publicReplies')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($builder) use ($search): void {
                    $builder->where('subject', 'like', "%{$search}%")
                        ->orWhere('ticket_number', 'like', "%{$search}%");
                });
            })
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->latest('updated_at')
            ->paginate(
                perPage: (int) ($filters['per_page'] ?? 10),
                page: (int) ($filters['page'] ?? 1),
            );
    }

    public function formOptions(): array
    {
        return [
            'categories' => SupportTicketCategory::query()
                ->where('status', true)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'name', 'color'])
                ->map(fn (SupportTicketCategory $category): array => [
                    'id' => $category->id,
                    'name' => $category->name,
                    'color' => $category->color,
                ])
                ->values()
                ->all(),
            'priorities' => ['low', 'medium', 'high', 'urgent'],
            'default_priority' => (string) $this->settings->value('general.default_priority', 'medium'),
            'allow_customer_close' => (bool) $this->settings->value('general.allow_customer_close', false),
            'attachment_limits' => [
                'allowed_extensions' => $this->attachments->allowedExtensions(),
                'max_files' => SupportTicketAttachmentService::MAX_FILES_PER_ACTION,
                'max_file_mb' => $this->attachments->maxFileMb(),
                'max_image_mb' => $this->attachments->maxFileMbForExtension('jpg'),
                'max_document_mb' => $this->attachments->maxFileMbForExtension('pdf'),
            ],
        ];
    }

    public function create(User $user, array $data, array $files = []): SupportTicket
    {
        $customer = $this->customer($user);
        unset($data['attachments']);

        return DB::transaction(function () use ($customer, $user, $data, $files): SupportTicket {
            $ticket = $this->tickets->create([
                ...$data,
                'customer_id' => $customer->id,
                'customer_name' => $customer->name ?: $user->name,
                'customer_email' => $customer->email ?: $user->email,
                'customer_phone' => $customer->phone ?: $user->phone,
                'customer_address' => $customer->billingAddress(),
                'source' => 'portal',
                'status' => 'open',
            ], $user);

            $stored = $this->attachments->store($ticket, $files, $user);
            if ($stored !== []) {
                $this->inbox->ensure($ticket->refresh());
                $this->activities->record(
                    ticket: $ticket,
                    type: 'attachments_added',
                    title: 'Customer attachments added',
                    description: count($stored).' attachment(s) were added by the customer.',
                    userId: $user->id,
                    data: ['file_names' => collect($stored)->pluck('file_name')->all()],
                );
            }

            return $ticket->load(['category', 'assignee', 'ticketAttachments']);
        });
    }

    public function find(User $user, SupportTicket $ticket): SupportTicket
    {
        $owned = $this->ownedTicket($user, $ticket);

        return $owned->load([
            'category',
            'assignee',
            'ticketAttachments',
            'publicReplies' => fn ($query) => $query->with(['author', 'attachments']),
        ])->loadCount('publicReplies');
    }

    public function reply(
        User $user,
        SupportTicket $ticket,
        ?string $message,
        array $files = [],
    ): SupportTicketReply {
        $owned = $this->ownedTicket($user, $ticket);

        if ($owned->status === 'closed') {
            throw ValidationException::withMessages([
                'message' => 'This ticket is closed. Create a new ticket if you need more help.',
            ]);
        }

        $reply = DB::transaction(function () use ($owned, $user, $message, $files): SupportTicketReply {
            $reply = SupportTicketReply::create([
                'ticket_id' => $owned->id,
                'message' => $message ?? '',
                'type' => 'reply',
                'is_internal' => false,
                'author_id' => $user->id,
                'author_name' => $user->name,
                'author_email' => $user->email,
                'author_type' => 'customer',
            ]);

            $this->attachments->store($owned, $files, $user, $reply);

            $updates = ['updated_by' => $user->id];
            if (in_array($owned->status, ['awaiting_response', 'resolved'], true)) {
                $updates['status'] = 'open';
                $updates['resolved_at'] = null;
                $updates['closed_at'] = null;
            }
            $owned->update($updates);

            return $reply->load('attachments');
        });

        $freshTicket = $owned->fresh(['customer', 'assignee']);
        $this->inbox->mirrorReply($freshTicket, $reply);
        $this->activities->record(
            ticket: $freshTicket,
            type: 'customer_reply_added',
            title: 'Customer replied',
            description: 'The customer added a reply from the support portal.',
            userId: $user->id,
            data: ['reply_id' => $reply->id, 'attachment_count' => $reply->attachments->count()],
        );
        $this->notifications->customerReplyAdded($freshTicket, $reply->message, $user->id);

        return $reply;
    }

    public function close(User $user, SupportTicket $ticket): SupportTicket
    {
        $owned = $this->ownedTicket($user, $ticket);

        if (! $this->settings->value('general.allow_customer_close', false)) {
            throw ValidationException::withMessages([
                'ticket' => 'Customers are not allowed to close support tickets.',
            ]);
        }

        if ($owned->status === 'closed') {
            return $owned->load(['category', 'assignee']);
        }

        $oldStatus = $owned->status;
        $now = now();
        $owned->update([
            'status' => 'closed',
            'resolved_at' => $owned->resolved_at ?: $now,
            'closed_at' => $now,
            'updated_by' => $user->id,
        ]);
        $freshTicket = $owned->fresh(['category', 'assignee', 'customer']);

        $this->activities->record(
            ticket: $freshTicket,
            type: 'customer_closed_ticket',
            title: 'Ticket closed by customer',
            description: "Status changed from {$oldStatus} to closed by the customer.",
            userId: $user->id,
            oldValues: ['status' => $oldStatus],
            newValues: ['status' => 'closed'],
        );

        return $freshTicket;
    }

    public function download(
        User $user,
        SupportTicket $ticket,
        SupportTicketAttachment $attachment,
    ): StreamedResponse {
        $owned = $this->ownedTicket($user, $ticket);
        abort_unless((int) $attachment->ticket_id === (int) $owned->id, 404);

        return $this->attachments->download($attachment);
    }

    private function customer(User $user): Customer
    {
        $customer = $user->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        return $customer;
    }

    private function ownedTicket(User $user, SupportTicket $ticket): SupportTicket
    {
        $customer = $this->customer($user);
        abort_unless((int) $ticket->customer_id === (int) $customer->id, 404);

        return $ticket;
    }
}
