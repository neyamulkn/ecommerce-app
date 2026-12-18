<?php

namespace Modules\MultiVendor\Data;

final readonly class SellerCommissionBenefit
{
    public function __construct(
        public string $behavior = 'normal',
        public ?float $value = null,
        public ?string $sourceType = null,
        public ?int $sourceId = null,
    ) {}

    public static function normal(): self
    {
        return new self;
    }
}
