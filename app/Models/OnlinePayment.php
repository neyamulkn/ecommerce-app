<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/** One try to pay through a gateway. A paid one leads to a PaymentTransaction, which is what the accounts count. */
class OnlinePayment extends Model
{
    public const STARTED = 'started';

    public const FAILED = 'failed';

    public const CANCELLED = 'cancelled';

    public const PAID = 'paid';

    /** The customer paid, but the money does not fit the order: staff have to decide. */
    public const REVIEW = 'review';

    /** Staff dealt with a payment that needed review. */
    public const CLOSED = 'closed';

    /** The gateway can still say "paid": customers retry on its page after a refused card. */
    public const OPEN = [self::STARTED, self::FAILED, self::CANCELLED];

    protected $guarded = ['id'];

    protected $casts = [
        'response' => 'array',
        'checked_at' => 'datetime',
        'paid_at' => 'datetime',
    ];

    public function source(): MorphTo
    {
        return $this->morphTo();
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(PaymentTransaction::class, 'payment_transaction_id');
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(OnlinePaymentRefund::class);
    }

    public function isOpen(): bool
    {
        return in_array($this->status, self::OPEN, true);
    }
}
