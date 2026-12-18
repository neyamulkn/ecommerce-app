<?php

namespace Modules\Marketing\Services;

use App\Models\CommunicationAccount;
use App\Services\CommunicationAccountService;
use Illuminate\Support\Carbon;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingCampaignRecipient;

class MarketingCampaignProgressService
{
    public function __construct(
        private readonly MarketingSettingsService $settings,
        private readonly CommunicationAccountService $communicationAccounts,
    ) {}

    public function refresh(MarketingCampaign $campaign): void
    {
        $campaign->refresh();

        if (! in_array($campaign->status, ['processing', 'paused'], true)) {
            return;
        }

        $statusCounts = $campaign->recipients()
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');
        $hasActiveRecipients = (int) $statusCounts->get('batched', 0)
            + (int) $statusCounts->get('queued', 0) > 0;
        $hasPendingRecipients = (int) $statusCounts->get('pending', 0) > 0;
        $attributes = [
            'sent_count' => (int) $statusCounts->get('sent', 0),
            'failed_count' => (int) $statusCounts->get('failed', 0)
                + (int) $statusCounts->get('skipped', 0),
        ];

        if ($campaign->status === 'paused') {
            $campaign->update($attributes);

            return;
        }

        if ($hasActiveRecipients) {
            $campaign->update([
                ...$attributes,
                'status' => 'processing',
                'completed_at' => null,
            ]);

            return;
        }

        if ($hasPendingRecipients) {
            $campaign->update([
                ...$attributes,
                'status' => 'scheduled',
                'scheduled_at' => $this->nextDispatchAt($campaign),
                'completed_at' => null,
            ]);

            return;
        }

        $campaign->update([
            ...$attributes,
            'status' => 'completed',
            'completed_at' => now(),
        ]);
    }

    public function remainingCapacity(MarketingCampaign $campaign): ?int
    {
        $localNow = now(business_timezone());
        $limits = [];

        if ($campaign->daily_recipient_limit !== null) {
            $limits[] = max(
                0,
                $campaign->daily_recipient_limit - $this->usageBetween(
                    $campaign,
                    $localNow->copy()->startOfDay()->utc(),
                    $localNow->copy()->endOfDay()->utc(),
                ),
            );
        }

        if ($campaign->hourly_recipient_limit !== null) {
            $limits[] = max(
                0,
                $campaign->hourly_recipient_limit - $this->usageBetween(
                    $campaign,
                    now()->subHour(),
                    now(),
                ),
            );
        }

        $sender = $this->senderAccount($campaign);
        if ($sender) {
            $localNow = now(business_timezone());
            $senderCapacity = $this->communicationAccounts->remainingMarketingCapacity(
                $sender,
                $this->reservedSenderRecipients(
                    $sender,
                    $localNow->copy()->startOfDay()->utc(),
                ),
                $this->reservedSenderRecipients($sender, now()->startOfHour()),
            );

            if ($senderCapacity !== null) {
                $limits[] = $senderCapacity;
            }
        }

        return $limits === [] ? null : min($limits);
    }

    private function nextDispatchAt(MarketingCampaign $campaign): Carbon
    {
        $timezone = business_timezone();
        $localNow = now($timezone);
        $dailyUsage = $this->usageBetween(
            $campaign,
            $localNow->copy()->startOfDay()->utc(),
            $localNow->copy()->endOfDay()->utc(),
        );
        $hourlyUsage = $this->usageBetween(
            $campaign,
            now()->subHour(),
            now(),
        );
        $dailyLimitReached = $campaign->daily_recipient_limit !== null
            && $dailyUsage >= $campaign->daily_recipient_limit;
        $hourlyLimitReached = $campaign->hourly_recipient_limit !== null
            && $hourlyUsage >= $campaign->hourly_recipient_limit;
        $next = match (true) {
            $dailyLimitReached => $localNow->copy()->addDay()->startOfDay(),
            $hourlyLimitReached => $this->nextHourlyWindow($campaign),
            default => $localNow->copy()->addMinute(),
        };
        $hasImmediatelyAvailableRecipient = $campaign->recipients()
            ->where('status', 'pending')
            ->where(function ($query): void {
                $query->whereNull('available_at')->orWhere('available_at', '<=', now());
            })
            ->exists();

        if (! $hasImmediatelyAvailableRecipient) {
            $nextRecipientAt = $campaign->recipients()
                ->where('status', 'pending')
                ->whereNotNull('available_at')
                ->min('available_at');

            if ($nextRecipientAt) {
                $recipientAvailableAt = Carbon::parse($nextRecipientAt, 'UTC');

                if ($recipientAvailableAt->greaterThan($next)) {
                    $next = $recipientAvailableAt;
                }
            }
        }
        $sender = $this->senderAccount($campaign);
        if ($sender) {
            $senderAvailableAt = $this->communicationAccounts->nextMarketingAvailableAt($sender);
            if ($senderAvailableAt->greaterThan($next)) {
                $next = $senderAvailableAt;
            }
        }

        return $this->settings->nextAllowedAt($next->utc(), $campaign->sending_schedule);
    }

    public function senderAccount(MarketingCampaign $campaign): ?CommunicationAccount
    {
        $campaign->loadMissing('channels');
        $channel = $campaign->channels->firstWhere('is_enabled', true)?->channel;
        $senderId = $channel
            ? (int) data_get($campaign->tracking, "resolved_sender_accounts.{$channel}")
            : 0;

        return $channel && $senderId
            ? $this->communicationAccounts->resolveCampaignSender($channel, $senderId)
            : null;
    }

    private function usageBetween(MarketingCampaign $campaign, Carbon $start, Carbon $end): int
    {
        return $campaign->recipients()
            ->whereBetween('queued_at', [$start, $end])
            ->count();
    }

    private function nextHourlyWindow(MarketingCampaign $campaign): Carbon
    {
        $oldestQueuedAt = $campaign->recipients()
            ->where('queued_at', '>=', now()->subHour())
            ->oldest('queued_at')
            ->value('queued_at');

        return $oldestQueuedAt
            ? Carbon::parse($oldestQueuedAt, 'UTC')->addHour()
            : now()->addMinute();
    }

    private function reservedSenderRecipients(CommunicationAccount $account, Carbon $since): int
    {
        return MarketingCampaignRecipient::query()
            ->where('status', 'batched')
            ->where('queued_at', '>=', $since)
            ->whereHas('campaign', fn ($query) => $query->where(
                "tracking->resolved_sender_accounts->{$account->channel}",
                $account->id,
            ))
            ->count();
    }
}
