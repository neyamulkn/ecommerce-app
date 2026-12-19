<?php

namespace App\Support\Payments;

final readonly class GatewayRefund
{
    /** Accepted; the customer's bank can still take days. */
    public const PROCESSING = 'processing';

    public const REFUNDED = 'refunded';

    public const REFUSED = 'refused';

    public function __construct(
        public string $state,
        public ?string $reference = null,
        public ?string $note = null,
    ) {}
}
