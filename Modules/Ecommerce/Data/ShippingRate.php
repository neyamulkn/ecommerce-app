<?php

namespace Modules\Ecommerce\Data;

use ArrayAccess;

/** What one parcel costs in one zone: a base charge up to the included weight, then a charge per started kg. */
final readonly class ShippingRate
{
    public function __construct(
        public float $baseCharge,
        public float $includedWeight,
        public float $extraCharge,
        public ?float $freeOver,
        public ?int $minDays,
        public ?int $maxDays,
    ) {}

    /** @param array<string, mixed>|ArrayAccess<string, mixed> $row a zone or a seller's own rate */
    public static function fromRow(array|ArrayAccess $row): self
    {
        return new self(
            (float) $row['base_charge'],
            (float) $row['included_weight'],
            (float) $row['extra_charge'],
            $row['free_over'] !== null ? (float) $row['free_over'] : null,
            $row['min_days'] !== null ? (int) $row['min_days'] : null,
            $row['max_days'] !== null ? (int) $row['max_days'] : null,
        );
    }

    public function isFreeFor(float $subtotal): bool
    {
        return $this->freeOver !== null && $this->freeOver > 0 && $subtotal >= $this->freeOver;
    }

    public function chargeFor(float $weight): float
    {
        // Rounded first, so 2.0000001 kg from adding floats is not billed as 3 kg.
        $extraKilograms = (int) ceil(round(max(0, $weight - $this->includedWeight), 3));

        return round($this->baseCharge + $extraKilograms * $this->extraCharge, 2);
    }
}
