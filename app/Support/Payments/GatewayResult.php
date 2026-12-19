<?php

namespace App\Support\Payments;

/** What a gateway says about a payment, in words every gateway shares. */
final readonly class GatewayResult
{
    public const PENDING = 'pending';

    public const PAID = 'paid';

    public const FAILED = 'failed';

    public const CANCELLED = 'cancelled';

    /** @param  array<string, mixed>  $details  Kept for the records: never a full card number. */
    public function __construct(
        public string $state,
        public ?string $reference = null,
        public float $amount = 0.0,
        public string $currency = '',
        /** How the customer paid, e.g. "BKASH-BKash". */
        public ?string $label = null,
        /** The gateway advises to check the customer before shipping. */
        public bool $risky = false,
        public ?string $note = null,
        public array $details = [],
    ) {}
}
