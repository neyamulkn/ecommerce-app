<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\HRM\Http\Requests\UpdateHRMSettingsRequest;
use Modules\HRM\Models\Branch;
use Modules\HRM\Models\Employee;
use Modules\HRM\Services\HRMNotificationService;

class HRMSettingController extends Controller
{
    public function __construct(private readonly HRMNotificationService $notifications) {}

    public function show(): JsonResponse
    {
        $module = $this->installedModule();

        return ApiResponse::success([
            'module' => [
                'slug' => $module->slug,
                'name' => $module->name,
                'status' => $module->status,
            ],
            'defaults' => $this->defaults(),
            'settings' => $this->settings($module),
            'branches' => Branch::query()->active()->orderBy('name')->get(['id', 'name']),
            // Who "Manager" and "HR" actually resolve to for the Leave approval
            // flow — surfaced here so admins can verify their setup instead of
            // discovering silent fallbacks (no manager assigned => skips straight
            // to HR) only after a leave request behaves unexpectedly.
            'hr_approvers' => $this->notifications->usersWithPermissionDetailed('hrm-leave-approve'),
            'manager_coverage' => [
                'with_manager' => Employee::query()->whereIn('status', ['active', 'probation', 'on_notice'])->whereNotNull('reporting_manager_id')->count(),
                'total' => Employee::query()->whereIn('status', ['active', 'probation', 'on_notice'])->count(),
            ],
        ]);
    }

    public function update(UpdateHRMSettingsRequest $request): JsonResponse
    {
        $module = $this->installedModule();
        $submittedSettings = $request->validated('settings', []);
        $settings = array_replace_recursive($this->defaults(), $submittedSettings);

        $module->update([
            'settings' => $settings,
        ]);

        return ApiResponse::success([
            'settings' => $module->refresh()->settings,
        ], 'HRM settings saved.');
    }

    private function installedModule(): InstalledPackage
    {
        return InstalledPackage::query()
            ->where('slug', 'hrm')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
    }

    private function settings(InstalledPackage $module): array
    {
        return array_replace_recursive(
            $this->defaults(),
            is_array($module->settings) ? $module->settings : []
        );
    }

    private function defaults(): array
    {
        $path = base_path('Modules/HRM/Config/settings.php');

        return is_file($path) ? require $path : [];
    }
}
