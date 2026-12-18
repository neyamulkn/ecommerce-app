<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceSettingsRequest;
use Modules\Ecommerce\Services\EcommerceSettingsService;

class EcommerceSettingController extends Controller
{
    public function __construct(
        private readonly EcommerceSettingsService $settings,
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success([
            'settings' => $this->settings->all(),
        ]);
    }

    public function update(UpdateEcommerceSettingsRequest $request): JsonResponse
    {
        $module = InstalledPackage::query()
            ->where('slug', 'ecommerce')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
        $settings = array_replace_recursive($this->settings->all(), $request->validated('settings'));
        $module->update(['settings' => $settings]);

        return ApiResponse::success([
            'settings' => $settings,
        ], 'Ecommerce settings saved.');
    }
}
