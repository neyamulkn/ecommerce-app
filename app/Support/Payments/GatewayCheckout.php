<?php

namespace App\Support\Payments;

/** What a gateway needs to show its payment page. Amounts are in the gateway's currency. */
final readonly class GatewayCheckout
{
    /** @param  array<string, mixed>  $address */
    public function __construct(
        public string $number,
        public float $amount,
        public string $currency,
        public string $description,
        public int $quantity,
        public string $customerName,
        public ?string $customerEmail,
        public ?string $customerPhone,
        public array $address,
        public string $successUrl,
        public string $failUrl,
        public string $cancelUrl,
        public string $notifyUrl,
    ) {}
}
