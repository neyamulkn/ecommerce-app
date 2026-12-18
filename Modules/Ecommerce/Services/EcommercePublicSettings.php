<?php

namespace Modules\Ecommerce\Services;

use App\Contracts\PublicSettingsProvider;

/** Storefront look settings visitors need (product card), shipped with the site settings each page loads. */
class EcommercePublicSettings implements PublicSettingsProvider
{
    public function __construct(private readonly EcommerceSettingsService $settings) {}

    public function publicSettings(): array
    {
        return ['ecommerce' => ['product_card' => $this->settings->value('product_card', [])]];
    }
}
