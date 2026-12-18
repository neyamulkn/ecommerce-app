<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Services\B2BCustomerService;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleSettingsService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class B2BWholesaleAvailabilityController extends Controller
{
    public function __construct(
        private readonly B2BWholesaleSettingsService $settings,
        private readonly B2BCustomerService $customers,
    ) {}

    public function __invoke(): JsonResponse
    {
        return ApiResponse::success([
            'available' => true,
            'addon' => (string) config('ecommerce-b2b-wholesale.name', 'B2B & Wholesale'),
            'version' => (string) config('ecommerce-b2b-wholesale.version', '1.0.0'),
            'product_form' => [
                'enabled' => (bool) $this->settings->value('pricing.product_specific_enabled', true),
                'allow_public_pricing' => (bool) $this->settings->value('pricing.allow_public_pricing', true),
                'allow_customer_specific_pricing' => (bool) $this->settings->value('pricing.allow_customer_specific_pricing', true),
                'allow_purchase_restrictions' => (bool) $this->settings->value('pricing.allow_purchase_restrictions', true),
                'default_audience' => (string) $this->settings->value('pricing.default_audience', 'approved_b2b'),
                'default_minimum_quantity' => (int) $this->settings->value('pricing.default_minimum_quantity', 10),
                'options' => $this->customers->productPricingOptions(),
            ],
        ]);
    }
}
