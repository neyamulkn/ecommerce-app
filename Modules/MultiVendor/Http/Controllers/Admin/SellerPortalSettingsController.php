<?php

namespace Modules\MultiVendor\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\MultiVendor\Http\Requests\UpdateSellerPortalSettingsRequest;
use Modules\MultiVendor\Services\SellerPortalSettings;

class SellerPortalSettingsController extends Controller
{
    public function show(SellerPortalSettings $settings): JsonResponse
    {
        return ApiResponse::success($settings->all());
    }

    public function update(UpdateSellerPortalSettingsRequest $request, SellerPortalSettings $settings): JsonResponse
    {
        return ApiResponse::success($settings->update($request->validated()), 'Seller portal settings updated.');
    }
}
