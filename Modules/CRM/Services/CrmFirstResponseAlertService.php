<?php

namespace Modules\CRM\Services;

use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Modules\CRM\Models\CrmLead;
use Throwable;

class CrmFirstResponseAlertService
{
    /** Older and imported leads are left out so that staff are not flooded with alerts all at once. */
    private const MAX_LEAD_AGE_DAYS = 7;

    private ?array $managerIds = null;

    public function __construct(
        private readonly CrmSettingsService $settings,
        private readonly NotificationService $notifications,
    ) {}

    public function sendDueAlerts(): int
    {
        $minutes = $this->settings->firstResponseAlertMinutes();

        if ($minutes === 0) {
            return 0;
        }

        $sent = 0;

        CrmLead::query()
            ->where('status', $this->settings->value('general.default_lead_status', 'new'))
            ->whereNull('last_contacted_at')
            ->whereNull('converted_at')
            ->whereNull('metadata->imported')
            ->where('created_at', '>=', now()->subDays(self::MAX_LEAD_AGE_DAYS))
            ->where('created_at', '<=', now()->subMinutes($minutes))
            ->chunkById(100, function (Collection $leads) use ($minutes, &$sent): void {
                foreach ($leads as $lead) {
                    $sent += $this->alert($lead, $minutes);
                }
            });

        return $sent;
    }

    private function alert(CrmLead $lead, int $minutes): int
    {
        $alerts = (array) data_get($lead->metadata, 'first_response_alerts', []);
        $sent = 0;

        if ($lead->assigned_to && empty($alerts['owner'])) {
            $sent += $this->notify($lead, (int) $lead->assigned_to, 'owner');
            $alerts['owner'] = now()->toISOString();
        }

        // Unassigned leads have nobody else to chase them, so managers hear about them straight away.
        $managersAreDue = ! $lead->assigned_to || $lead->created_at->lte(now()->subMinutes($minutes * 2));

        if ($managersAreDue && empty($alerts['manager'])) {
            foreach ($this->managerIds() as $managerId) {
                if ($managerId !== (int) $lead->assigned_to) {
                    $sent += $this->notify($lead, $managerId, 'manager');
                }
            }

            $alerts['manager'] = now()->toISOString();
        }

        // Saved without touching updated_at, which the lead timeline reads as a status change.
        $lead->timestamps = false;
        $lead->forceFill(['metadata' => [...(array) $lead->metadata, 'first_response_alerts' => $alerts]])->saveQuietly();

        return $sent;
    }

    private function notify(CrmLead $lead, int $userId, string $audience): int
    {
        $url = "/admin/crm/leads/{$lead->id}";

        try {
            $this->notifications->sendToUser(
                userId: $userId,
                type: 'crm_first_response_due',
                title: 'New lead is waiting',
                message: $audience === 'owner'
                    ? "{$lead->name} has not been contacted yet. Please contact them now."
                    : "{$lead->name} has not been contacted yet. Please check who should contact them.",
                notifiable: $lead,
                data: [
                    'module' => 'crm',
                    'lead_id' => $lead->id,
                    'url' => $url,
                    'action_url' => $url,
                ],
                panel: 'admin',
                channels: [NotificationService::CHANNEL_DATABASE],
                idempotencyKey: "crm:lead:{$lead->id}:first-response:{$audience}:{$userId}",
            );

            return 1;
        } catch (Throwable $exception) {
            report($exception);

            return 0;
        }
    }

    /**
     * @return array<int, int>
     */
    private function managerIds(): array
    {
        return $this->managerIds ??= User::query()
            ->where('user_type', 'admin')
            ->where('status', 'active')
            ->whereHas('roles', function (Builder $roles): void {
                $roles->where('roles.slug', 'super-admin')
                    ->orWhere(function (Builder $roles): void {
                        $roles->where('roles.is_active', true)
                            ->whereHas('permissions', fn (Builder $permissions) => $permissions
                                ->where('permissions.permission_key', 'crm-leads-view-all')
                                ->where('permissions.status', true));
                    });
            })
            ->pluck('id')
            ->map(fn ($id): int => (int) $id)
            ->all();
    }
}
