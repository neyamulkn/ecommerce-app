<?php

namespace Modules\CRM\Services;

use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class CrmTodayWorkService
{
    private const SECTION_SIZE = 5;

    public function __construct(
        private readonly CrmRecordService $records,
        private readonly CrmSettingsService $settings,
    ) {}

    /**
     * The staff member's work in the order it should be done. Each list keeps the normal CRM record access rules.
     *
     * @return array<string, LengthAwarePaginator>
     */
    public function sections(User $user): array
    {
        $canViewLeads = $user->isSuperAdmin() || $user->hasPermission('crm-leads');
        $canViewFollowUps = $user->isSuperAdmin() || $user->hasPermission('crm-follow-ups');
        $sections = [];

        if ($canViewLeads) {
            $sections['new_leads'] = $this->leads([
                'status' => $this->settings->value('general.default_lead_status', 'new'),
                'never_contacted' => true,
            ], $user);
        }

        if ($canViewFollowUps) {
            $sections['overdue'] = $this->followUps('overdue', $user);
            $sections['today'] = $this->followUps('today', $user);
        }

        if ($canViewLeads) {
            $sections['no_next_step'] = $this->leads(['follow_up_timing' => 'no_follow_up'], $user);
        }

        return $sections;
    }

    private function leads(array $filters, User $user): LengthAwarePaginator
    {
        return $this->records->list('leads', [...$filters, 'lead_scope' => 'active', 'per_page' => self::SECTION_SIZE], $user);
    }

    private function followUps(string $scope, User $user): LengthAwarePaginator
    {
        return $this->records->list('follow-ups', ['follow_up_scope' => $scope, 'per_page' => self::SECTION_SIZE], $user);
    }
}
