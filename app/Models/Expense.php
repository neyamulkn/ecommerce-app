<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Expense extends Model
{
    use HasOptionalMorphTo, SoftDeletes;

    protected $fillable = [
        'expense_no', 'module_key', 'source_type', 'source_id', 'customer_id', 'supplier_id', 'supplier_name', 'paid_to', 'reference_no',
        'expense_date', 'due_date', 'currency', 'subtotal', 'discount_type', 'discount_value', 'discount_amount',
        'tax_type', 'tax_value', 'tax_amount', 'additional_charge', 'round_off', 'total_amount', 'paid_amount',
        'due_amount', 'status', 'payment_status', 'approved_by', 'approved_at', 'created_by', 'internal_note', 'meta',
        'is_billable', 'charge_amount',
    ];

    protected $casts = [
        'expense_date' => 'date', 'due_date' => 'date', 'approved_at' => 'datetime', 'meta' => 'array',
        'subtotal' => 'decimal:2', 'discount_value' => 'decimal:2', 'discount_amount' => 'decimal:2',
        'tax_value' => 'decimal:2', 'tax_amount' => 'decimal:2', 'additional_charge' => 'decimal:2',
        'round_off' => 'decimal:2', 'total_amount' => 'decimal:2', 'paid_amount' => 'decimal:2', 'due_amount' => 'decimal:2',
        'is_billable' => 'boolean', 'charge_amount' => 'decimal:2',
    ];

    public function source(): MorphTo
    {
        return $this->morphTo();
    }

    public function billedItem(): HasOne
    {
        return $this->hasOne(InvoiceItem::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ExpenseItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class)->latest('paid_at')->latest();
    }

    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable')->latest();
    }

    public function activities(): HasMany
    {
        return $this->hasMany(ActivityTimeline::class, 'subject_id')->where('subject_type', self::class)->latest();
    }
}
