<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Services\ActivityTimelineService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\SupportTickets\Http\Requests\UpdateSupportTicketSettingsRequest;
use Modules\SupportTickets\Services\SupportTicketAssignmentService;
use Modules\SupportTickets\Services\SupportTicketSettingsService;

class SupportTicketSettingController extends Controller
{
    public function __construct(
        private readonly SupportTicketSettingsService $settings,
        private readonly SupportTicketAssignmentService $assignment,
        private readonly ActivityTimelineService $activities,
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success([
            'settings' => $this->settings->forAdmin(),
            'eligible_staff' => $this->assignment->eligibleStaffOptions(),
        ]);
    }

    public function update(UpdateSupportTicketSettingsRequest $request): JsonResponse
    {
        $module = $this->installedModule();
        $oldSettings = $module->settings;
        $settings = $this->settings->normalize($request->validated('settings', []));
        $autoAssignment = (bool) ($settings['automation']['auto_assignment_enabled'] ?? false);
        $settings['automation']['eligible_staff_ids'] = $this->assignment->validateEligibleStaffIds(
            $settings['automation']['eligible_staff_ids'] ?? [],
            $autoAssignment,
        );

        $settings = $this->settings->update(
            $module,
            $settings,
            $request->file('support_avatar'),
            $request->boolean('remove_support_avatar'),
        );

        $this->activities->record(
            eventKey: 'support_tickets.settings_updated',
            subject: $module,
            moduleKey: 'support_tickets',
            title: 'Support ticket settings updated',
            description: 'Automation, SLA, or notification settings were changed.',
            userId: $request->user()?->id,
            type: 'settings_updated',
            oldValues: $oldSettings,
            newValues: $settings,

        );

        return ApiResponse::success([
            'settings' => $this->settings->forAdmin($settings),
        ], 'Support ticket settings saved.');
    }

    private function installedModule(): InstalledPackage
    {
        return InstalledPackage::query()
            ->where('slug', 'support-tickets')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
    }
}
