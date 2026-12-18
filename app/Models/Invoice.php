<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Invoice extends Model
{
    use HasOptionalMorphTo, SoftDeletes;

    protected $fillable = [
        'invoice_no',
        'source_type',
        'source_id',
        'module_key',
        'customer_id',
        'billing_name',
        'billing_email',
        'billing_phone',
        'billing_address',
        'reference_no',
        'currency',
        'currency_snapshot',
        'subtotal',
        'discount_type',
        'discount_value',
        'discount',
        'tax_type',
        'tax_value',
        'tax',
        'service_fee',
        'additional_charge',
        'round_off',
        'total',
        'paid_amount',
        'due_amount',
        'status',
        'payment_status',
        'issue_date',
        'due_date',
        'paid_at',
        'created_by',
        'issued_at',
        'issued_by',
        'note',
        'customer_note',
        'internal_note',
        'terms',
        'meta',
    ];

    protected $casts = [
        'subtotal' => 'decimal:2',
        'discount_value' => 'decimal:2',
        'discount' => 'decimal:2',
        'tax_value' => 'decimal:2',
        'tax' => 'decimal:2',
        'service_fee' => 'decimal:2',
        'additional_charge' => 'decimal:2',
        'round_off' => 'decimal:2',
        'total' => 'decimal:2',
        'paid_amount' => 'decimal:2',
        'due_amount' => 'decimal:2',
        'issue_date' => 'date',
        'due_date' => 'date',
        'paid_at' => 'datetime',
        'issued_at' => 'datetime',
        'meta' => 'array',
        'currency_snapshot' => 'array',
    ];

    public function displayBillingAddress(): ?string
    {
        return $this->customer?->billingAddress() ?: $this->billing_address;
    }

    public function scopeVisibleTo(Builder $query, ?User $user): Builder
    {
        if (! $user) {
            return $query->whereRaw('1 = 0');
        }

        if ($user->isSuperAdmin() || $user->hasPermission('invoices-view-all')) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($user): void {
            $query->where('created_by', $user->id)
                ->orWhereHas('customer', fn (Builder $customerQuery) => $customerQuery
                    ->where('assigned_to', $user->id));
        });
    }

    public function isVisibleTo(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        if ($user->isSuperAdmin() || $user->hasPermission('invoices-view-all')) {
            return true;
        }

        if ((int) $this->created_by === (int) $user->id) {
            return true;
        }

        return $this->customer_id !== null
            && (int) $this->customer()->value('assigned_to') === (int) $user->id;
    }

    public function source(): MorphTo
    {
        return $this->morphTo();
    }

    public function scopeWithFinancialStatus(Builder $query, string $status): Builder
    {
        $query->whereNotIn('status', ['cancelled', 'void']);

        return match ($status) {
            'has_payment' => $query->where('paid_amount', '>', 0.009),
            'outstanding' => $query->where('due_amount', '>', 0.009),
            'overdue' => $query->where('due_amount', '>', 0.009)
                ->where('due_date', '<', today()->toDateString()),
            default => $query,
        };
    }

    public function scopeWithListStatus(Builder $query, string $status): Builder
    {
        if (in_array($status, ['active', 'has_payment', 'outstanding', 'overdue'], true)) {
            return $query->withFinancialStatus($status);
        }

        if (in_array($status, ['unpaid', 'partial', 'paid'], true)) {
            $query->whereNotIn('status', ['draft', 'cancelled', 'void']);

            return $status === 'unpaid'
                ? $query->whereIn('payment_status', ['unpaid', 'overdue'])
                : $query->where('payment_status', $status);
        }

        return $query->where('status', $status);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function issuedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class)->latest('paid_at')->latest();
    }

    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable')->latest();
    }
}
