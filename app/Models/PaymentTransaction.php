<?php

namespace App\Models;

use App\Casts\UtcDateTime;
use App\Models\Concerns\HasOptionalMorphTo;
use App\Services\CurrencyService;
use App\Services\FinanceSettingsService;
use App\Support\UniqueIdGenerator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class PaymentTransaction extends Model
{
    use HasOptionalMorphTo;

    protected $fillable = [
        'payment_no',
        'original_payment_id',
        'invoice_id',
        'expense_id',
        'source_type',
        'source_id',
        'module_key',
        'customer_id',
        'type',
        'direction',
        'amount',
        'currency',
        'method',
        'method_info',
        'status',
        'reference_no',
        'gateway_transaction_id',
        'gateway_response',
        'paid_at',
        'received_by',
        'note',
        'meta',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'gateway_response' => 'array',
        'paid_at' => UtcDateTime::class,
        'meta' => 'array',
    ];

    protected static function booted(): void
    {
        static::creating(function (PaymentTransaction $payment): void {
            $payment->payment_no ??= UniqueIdGenerator::generate(
                table: 'payment_transactions',
                column: 'payment_no',
                prefix: app(FinanceSettingsService::class)->prefix('payment'),
                length: 5,
                strategy: UniqueIdGenerator::DATE_SEQUENCE,
                dateFormat: 'Y',
                key: 'payment_transactions.payment_no'
            );

            $payment->direction = $payment->type === 'adjustment'
                ? ($payment->direction ?: 'credit')
                : self::directionForType($payment->type);
            $payment->currency = app(CurrencyService::class)->resolveCode($payment->currency);
        });
    }

    public static function directionForType(?string $type): string
    {
        return in_array($type, ['refund', 'expense_payment'], true) ? 'debit' : 'credit';
    }

    public function source(): MorphTo
    {
        return $this->morphTo();
    }

    public function originalPayment(): BelongsTo
    {
        return $this->belongsTo(self::class, 'original_payment_id');
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(self::class, 'original_payment_id')->where('type', 'refund');
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable')->latest();
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }

    public function causer(): BelongsTo
    {
        return $this->receiver();
    }
}
