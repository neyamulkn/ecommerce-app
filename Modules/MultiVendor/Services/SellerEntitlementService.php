<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Contracts\SellerEntitlementResolver;
use Modules\MultiVendor\Models\Seller;

class SellerEntitlementService
{
    public function __construct(private readonly SellerEntitlementResolver $resolver) {}

    public function values(Seller|int $seller): array
    {
        $sellerId = $seller instanceof Seller ? $seller->id : $seller;

        return $this->resolver
            ->forSellers(collect([(int) $sellerId]))
            ->get((int) $sellerId, []);
    }

    public function limit(Seller|int $seller, string $key): ?int
    {
        $value = $this->values($seller)[$key] ?? null;

        return is_numeric($value) ? max(0, (int) $value) : null;
    }

    public function allowed(Seller|int $seller, string $key, bool $default = true): bool
    {
        $values = $this->values($seller);

        return array_key_exists($key, $values) ? (bool) $values[$key] : $default;
    }

    public function assertWithinLimit(
        Seller|int $seller,
        string $key,
        int $used,
        int $additional,
        string $label,
    ): void {
        $limit = $this->limit($seller, $key);
        if ($limit === null || $used + $additional <= $limit) {
            return;
        }

        throw ValidationException::withMessages([
            'subscription' => ["{$label} limit reached: {$used} of {$limit} used. Upgrade the seller subscription to increase this limit."],
        ]);
    }
}
