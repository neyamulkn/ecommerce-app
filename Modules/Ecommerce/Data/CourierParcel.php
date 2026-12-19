<?php

namespace Modules\Ecommerce\Data;

final readonly class CourierParcel
{
    public function __construct(
        /** The shop's own unique number for this parcel. */
        public string $number,
        public string $name,
        public string $phone,
        public string $address,
        /** Cash to collect, in the courier's currency. */
        public float $codAmount,
        public int $quantity = 1,
        public ?string $description = null,
        public ?string $note = null,
    ) {}
}
