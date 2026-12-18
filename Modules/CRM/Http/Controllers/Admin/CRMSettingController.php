<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\CRM\Http\Requests\UpdateCRMSettingsRequest;
use Modules\CRM\Http\Requests\ReorderCrmPipelineStagesRequest;
use Modules\CRM\Services\CrmLeadAssignmentService;
use Modules\CRM\Services\CrmSettingsService;

class CRMSettingController extends Controller
{
    public function __construct(
        private readonly CrmSettingsService $settingsService,
        private readonly CrmLeadAssignmentService $leadAssignmentService,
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
            'defaults' => $this->settingsService->defaults(),
            'settings' => $this->settings($module),
            'assignment_staff' => $this->leadAssignmentService->eligibleStaffOptions(),
            'assignment_teams' => $this->leadAssignmentService->eligibleTeamOptions(),
            'reminder_channels' => $this->settingsService->availableFollowUpReminderChannelOptions(),
        ]);
    }

    public function update(UpdateCRMSettingsRequest $request): JsonResponse
    {
        $module = $this->installedModule();
        $settings = $this->settingsService->normalize($request->validated('settings', []));
        $autoAssignmentEnabled = (bool) ($settings['automation']['auto_assignment_enabled'] ?? false);
        $settings['automation']['eligible_staff_ids'] = $this->leadAssignmentService->validateEligibleStaffIds(
            $settings['automation']['eligible_staff_ids'] ?? [],
            $autoAssignmentEnabled,
        );
        $settings['notifications']['follow_up_reminder_channels'] = array_values(array_intersect(
            $this->settingsService->normalizeFollowUpReminderChannels(
                $settings['notifications']['follow_up_reminder_channels'] ?? []
            ),
            $this->settingsService->availableFollowUpReminderChannels(),
        ));

        $module->update([
            'settings' => $settings,
        ]);

        return ApiResponse::success([
            'settings' => $module->refresh()->settings,
            'assignment_staff' => $this->leadAssignmentService->eligibleStaffOptions(),
            'assignment_teams' => $this->leadAssignmentService->eligibleTeamOptions(),
            'reminder_channels' => $this->settingsService->availableFollowUpReminderChannelOptions(),
        ], 'CRM settings saved.');
    }

    public function reorderPipelineStages(ReorderCrmPipelineStagesRequest $request): JsonResponse
    {
        $this->installedModule();
        $this->settingsService->reorderPipelineStages($request->validated('stage_ids'));

        return ApiResponse::success(null, 'Pipeline order saved.');
    }

    private function installedModule(): InstalledPackage
    {
        return InstalledPackage::query()
            ->where('slug', 'crm')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
    }

    private function settings(InstalledPackage $module): array
    {
        return $this->settingsService->normalize(is_array($module->settings) ? $module->settings : []);
    }
}
