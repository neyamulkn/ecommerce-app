<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Http\Requests\UpdateB2BWholesaleSettingsRequest;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleNavigationService;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleSettingsService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class B2BWholesaleSettingController extends Controller
{
    public function __construct(
        private readonly B2BWholesaleSettingsService $settings,
        private readonly B2BWholesaleNavigationService $navigation,
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success(['settings' => $this->settings->all()]);
    }

    public function update(UpdateB2BWholesaleSettingsRequest $request): JsonResponse
    {
        $settings = $this->settings->replace($request->validated('settings'));
        $this->navigation->sync($settings);

        return ApiResponse::success(['settings' => $settings], 'B2B & Wholesale settings saved.');
    }
}
