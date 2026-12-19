<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A refund asked from a gateway. */
class OnlinePaymentRefund extends Model
{
    /** Asked, and no clear answer yet: asking again uses the same number, so money is never sent twice. */
    public const REQUESTED = 'requested';

    public const PROCESSING = 'processing';

    public const REFUNDED = 'refunded';

    public const REFUSED = 'refused';

    protected $guarded = ['id'];

    protected $casts = ['checked_at' => 'datetime'];

    public function onlinePayment(): BelongsTo
    {
        return $this->belongsTo(OnlinePayment::class);
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(PaymentTransaction::class, 'payment_transaction_id');
    }
}
