<?php

namespace Modules\Marketing\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Marketing\Http\Requests\UpdateMarketingSettingsRequest;
use Modules\Marketing\Services\MarketingCampaignReadinessService;
use Modules\Marketing\Services\MarketingSettingsService;

class MarketingSettingController extends Controller
{
    public function __construct(
        private readonly MarketingSettingsService $settings,
        private readonly MarketingCampaignReadinessService $readiness,
    ) {}

    public function show(): JsonResponse
    {
        $module = $this->installedModule();

        return ApiResponse::success([
            'module' => [
                'slug' => $module->slug,
                'name' => $module->name,
                'status' => $module->status,
            ],
            'defaults' => $this->settings->defaults(),
            'settings' => $this->settings->merge(is_array($module->settings) ? $module->settings : []),
            'readiness' => $this->readiness->status(),
        ]);
    }

    public function update(UpdateMarketingSettingsRequest $request): JsonResponse
    {
        $module = $this->installedModule();
        $settings = $this->settings->merge($request->validated('settings', []));

        $module->update([
            'settings' => $settings,
        ]);

        return ApiResponse::success([
            'settings' => $module->refresh()->settings,
        ], 'Marketing settings saved.');
    }

    private function installedModule(): InstalledPackage
    {
        return InstalledPackage::query()
            ->where('slug', 'marketing')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
    }
}
