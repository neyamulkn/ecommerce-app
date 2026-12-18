<?php

namespace Modules\SupportTickets\Models;

use App\Models\ActivityTimeline;
use App\Models\Customer;
use App\Models\InboxItemRead;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class SupportTicket extends Model
{
    use SoftDeletes;

    protected $table = 'support_tickets';

    protected $fillable = [
        'inbox_item_id', 'ticket_number', 'subject', 'description', 'category_id',
        'priority', 'status', 'module', 'related_type', 'order_ref', 'source',
        'customer_id', 'customer_name', 'customer_email', 'customer_phone', 'customer_address',
        'assigned_to', 'first_response_at', 'first_response_due_at', 'first_response_breached_at',
        'resolved_at', 'closed_at', 'due_at', 'resolution_breached_at',
        'internal_note', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'first_response_at' => 'datetime',
        'first_response_due_at' => 'datetime',
        'first_response_breached_at' => 'datetime',
        'resolution_breached_at' => 'datetime',
        'resolved_at' => 'datetime',
        'closed_at' => 'datetime',
        'due_at' => 'datetime',
    ];

    /* ── auto-generate ticket number ── */
    protected static function booted(): void
    {
        static::creating(function (self $ticket): void {
            if (empty($ticket->ticket_number)) {
                $ticket->ticket_number = 'TKT-'.strtoupper(Str::random(8));
            }
        });
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(SupportTicketCategory::class, 'category_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function assignees(): BelongsToMany
    {
        return $this->belongsToMany(
            User::class,
            'inbox_item_assignees',
            'inbox_item_id',
            'user_id',
            'inbox_item_id',
        )
            ->withPivot('assigned_by')
            ->withTimestamps();
    }

    public function isAssignedTo(User $user): bool
    {
        if ((int) $this->assigned_to === (int) $user->id) {
            return true;
        }

        $this->loadMissing('assignees');

        return $this->assignees->contains(
            fn (User $assignee): bool => (int) $assignee->id === (int) $user->id
        );
    }

    public function scopeVisibleTo(Builder $query, ?User $user): Builder
    {
        if (! $user) {
            return $query->whereRaw('1 = 0');
        }

        if ($user->isSuperAdmin() || $user->hasPermission('support-tickets-manage')) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($user): void {
            $query->where('support_tickets.created_by', $user->id)
                ->orWhere('support_tickets.assigned_to', $user->id)
                ->orWhereHas('assignees', fn (Builder $assignees) => $assignees->whereKey($user->id));
        });
    }

    public function canView(User $user): bool
    {
        if ($user->isSuperAdmin() || $user->hasPermission('support-tickets-manage')) {
            return true;
        }

        return (int) $this->created_by === (int) $user->id || $this->isAssignedTo($user);
    }

    public function canReply(User $user): bool
    {
        if ($user->isSuperAdmin() || (int) $this->created_by === (int) $user->id) {
            return true;
        }

        return $this->isAssignedTo($user) || $user->hasPermission('support-tickets-reply');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    public function replies(): HasMany
    {
        return $this->hasMany(SupportTicketReply::class, 'ticket_id')->orderBy('created_at');
    }

    public function publicReplies(): HasMany
    {
        return $this->hasMany(SupportTicketReply::class, 'ticket_id')
            ->where('is_internal', false)
            ->orderBy('created_at');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(SupportTicketAttachment::class, 'ticket_id');
    }

    public function ticketAttachments(): HasMany
    {
        return $this->hasMany(SupportTicketAttachment::class, 'ticket_id')
            ->whereNull('reply_id')
            ->latest('id');
    }

    public function activityLogs(): MorphMany
    {
        return $this->morphMany(ActivityTimeline::class, 'subject')->latest('id')->limit(50);
    }

    public function allActivityLogs(): MorphMany
    {
        return $this->morphMany(ActivityTimeline::class, 'subject');
    }

    public function readReceipts(): HasMany
    {
        return $this->hasMany(InboxItemRead::class, 'inbox_item_id', 'inbox_item_id');
    }

    public function isOpen(): bool
    {
        return in_array($this->status, ['open', 'in_progress', 'awaiting_response', 'pending']);
    }

    public function isResolved(): bool
    {
        return in_array($this->status, ['resolved', 'closed']);
    }
}
