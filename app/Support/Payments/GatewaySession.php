<?php

namespace App\Support\Payments;

final readonly class GatewaySession
{
    public function __construct(
        /** The gateway's page, where the customer pays. */
        public string $url,
        public string $reference,
    ) {}
}
