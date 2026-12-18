<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Quotation extends SalesDocument
{
    public const DOCUMENT_TYPE = 'quotation';

    public const MORPH_CLASS = 'quotation';

    protected $casts = [
        'currency_snapshot' => 'array',
        'subtotal' => 'decimal:2', 'discount_value' => 'decimal:2', 'discount' => 'decimal:2',
        'tax_value' => 'decimal:2', 'tax' => 'decimal:2', 'additional_charge' => 'decimal:2',
        'round_off' => 'decimal:2', 'total' => 'decimal:2', 'issue_date' => 'date',
        'expiry_date' => 'date', 'service_date' => 'date', 'sent_at' => 'datetime', 'accepted_at' => 'datetime',
        'rejected_at' => 'datetime', 'converted_at' => 'datetime', 'superseded_at' => 'datetime',
    ];

    public function scopeVisibleTo(Builder $query, ?User $user): Builder
    {
        if (! $user) {
            return $query->whereRaw('1 = 0');
        }

        if ($user->isSuperAdmin() || $user->hasPermission('quotations-view-all')) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($user): void {
            $query->where('assigned_to', $user->id)
                ->orWhere('created_by', $user->id);
        });
    }

    public function isVisibleTo(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        if ($user->isSuperAdmin() || $user->hasPermission('quotations-view-all')) {
            return true;
        }

        return (int) $this->assigned_to === (int) $user->id
            || (int) $this->created_by === (int) $user->id;
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function convertedInvoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class, 'converted_invoice_id');
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(Proposal::class);
    }

    public function rootQuotation(): BelongsTo
    {
        return $this->belongsTo(self::class, 'root_quotation_id');
    }

    public function revisedFrom(): BelongsTo
    {
        return $this->belongsTo(self::class, 'revised_from_id');
    }

    public function nextRevision(): HasOne
    {
        return $this->hasOne(self::class, 'revised_from_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(QuotationItem::class, 'sales_document_id')->orderBy('sort_order')->orderBy('id');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(ActivityTimeline::class, 'subject_id')
            ->where('subject_type', self::MORPH_CLASS)
            ->latest();
    }
}
