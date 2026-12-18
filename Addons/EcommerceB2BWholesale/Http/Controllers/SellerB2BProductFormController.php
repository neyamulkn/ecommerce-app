<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Services\B2BWholesaleSettingsService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class SellerB2BProductFormController extends Controller
{
    public function __invoke(B2BWholesaleSettingsService $settings): JsonResponse
    {
        $defaultAudience = (string) $settings->value('pricing.default_audience', 'approved_b2b');

        return ApiResponse::success([
            'enabled' => (bool) $settings->value('pricing.product_specific_enabled', true),
            'allow_public_pricing' => (bool) $settings->value('pricing.allow_public_pricing', true),
            'allow_customer_specific_pricing' => false,
            'allow_group_pricing' => false,
            'allow_purchase_restrictions' => (bool) $settings->value('pricing.allow_purchase_restrictions', true),
            'default_audience' => in_array($defaultAudience, ['everyone', 'approved_b2b'], true)
                ? $defaultAudience
                : 'approved_b2b',
            'default_minimum_quantity' => (int) $settings->value('pricing.default_minimum_quantity', 10),
        ]);
    }
}
