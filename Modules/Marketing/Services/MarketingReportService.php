<?php

namespace Modules\Marketing\Services;

use App\Models\CommunicationAccount;
use Illuminate\Database\Eloquent\Builder;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Models\MarketingEvent;

class MarketingReportService
{
    public function reports(array $filters = []): array
    {
        $campaigns = $this->filteredCampaigns($filters);
        $openTrackedCampaigns = (clone $campaigns)
            ->whereHas('channels', fn ($query) => $query
                ->where('channel', 'email')
                ->where(function ($configuration): void {
                    $configuration
                        ->whereNull('configuration->track_opens')
                        ->orWhere('configuration->track_opens', true);
                }));
        $clickTrackedCampaigns = (clone $campaigns)
            ->whereHas('channels', fn ($query) => $query
                ->where(function ($links): void {
                    $links->where('content', 'like', '%http://%')
                        ->orWhere('content', 'like', '%https://%')
                        ->orWhere('content', 'like', '%href=%');
                })
                ->where(function ($tracking): void {
                    $tracking->where('configuration->track_clicks', true)
                        ->orWhere(function ($emailDefault): void {
                            $emailDefault->where('channel', 'email')
                                ->whereNull('configuration->track_clicks');
                        });
                }));
        $sent = (int) (clone $campaigns)->sum('sent_count');
        $openTrackedSent = (int) $openTrackedCampaigns->sum('sent_count');
        $clickTrackedSent = (int) $clickTrackedCampaigns->sum('sent_count');
        $recipients = (int) (clone $campaigns)->sum('recipient_count');
        $failed = (int) (clone $campaigns)->sum('failed_count');
        $opened = MarketingEvent::query()
            ->where('event_type', 'opened')
            ->whereIn('campaign_id', (clone $campaigns)->select('id'))
            ->whereHas('campaign.channels', fn ($query) => $query->where('channel', 'email'))
            ->count();
        $clicked = MarketingEvent::query()
            ->where('event_type', 'clicked')
            ->whereIn('campaign_id', (clone $campaigns)->select('id'))
            ->count();
        $unsubscribed = MarketingEvent::query()
            ->where('event_type', 'unsubscribed')
            ->whereIn('campaign_id', (clone $campaigns)->select('id'))
            ->count();
        $recipientStatuses = MarketingCampaignRecipient::query()
            ->whereIn('campaign_id', (clone $campaigns)->select('id'))
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($total): int => (int) $total)
            ->all();
        $selectedCampaign = isset($filters['campaign_id'])
            ? (clone $campaigns)
                ->with(['audience:id,name', 'channels'])
                ->withCount([
                    'events as opened_count' => fn ($query) => $query->where('event_type', 'opened'),
                    'events as clicked_count' => fn ($query) => $query->where('event_type', 'clicked'),
                    'events as unsubscribed_count' => fn ($query) => $query->where('event_type', 'unsubscribed'),
                ])
                ->first()
            : null;
        $senderLabels = $selectedCampaign
            ? CommunicationAccount::query()
                ->whereKey($this->senderAccountId($selectedCampaign))
                ->pluck('label', 'id')
                ->all()
            : [];

        return [
            'summary' => [
                'campaigns' => (clone $campaigns)->count(),
                'recipients' => $recipients,
                'sent' => $sent,
                'remaining' => max(0, $recipients - $sent - $failed),
                'opened' => $opened,
                'open_rate' => $this->rate($opened, $openTrackedSent),
                'clicked' => $clicked,
                'click_rate' => $this->rate($clicked, $clickTrackedSent),
                'unsubscribed' => $unsubscribed,
                'failed' => $failed,
                'failure_rate' => $this->rate($failed, $sent + $failed),
                'delivery_rate' => $this->rate($sent, $sent + $failed),
            ],
            'selected_campaign' => $selectedCampaign
                ? $this->campaignData($selectedCampaign, $senderLabels)
                : null,
            'recipient_statuses' => $recipientStatuses,
            'recent_issues' => $this->recentIssues($campaigns),
        ];
    }

    private function filteredCampaigns(array $filters): Builder
    {
        return MarketingCampaign::query()
            ->when($filters['campaign_id'] ?? null, fn (Builder $query, int $id) => $query->whereKey($id))
            ->when($filters['search'] ?? null, fn (Builder $query, string $search) => $query->where('name', 'like', "%{$search}%"))
            ->when($filters['status'] ?? null, fn (Builder $query, string $status) => $query->where('status', $status))
            ->when($filters['channel'] ?? null, fn (Builder $query, string $channel) => $query->whereHas(
                'channels',
                fn (Builder $channelQuery) => $channelQuery->where('channel', $channel),
            ));
    }

    private function campaignData(MarketingCampaign $campaign, array $senderLabels = []): array
    {
        $channel = $campaign->channels->firstWhere('is_enabled', true) ?? $campaign->channels->first();
        $senderId = $this->senderAccountId($campaign);
        $sent = (int) $campaign->sent_count;
        $failed = (int) $campaign->failed_count;
        $recipients = (int) $campaign->recipient_count;
        $opened = (int) ($campaign->opened_count ?? 0);
        $clicked = (int) ($campaign->clicked_count ?? 0);

        return [
            'id' => $campaign->id,
            'name' => $campaign->name,
            'objective' => $campaign->objective,
            'status' => $campaign->status,
            'audience' => $campaign->audience ? [
                'id' => $campaign->audience->id,
                'name' => $campaign->audience->name,
            ] : null,
            'channel' => $channel?->channel,
            'channel_configuration' => $channel?->configuration ?? [],
            'sender' => $senderId
                ? ($senderLabels[$senderId] ?? 'Sender account unavailable')
                : 'Selected automatically at launch',
            'has_links' => $channel ? $this->messageHasLinks((string) $channel->content) : false,
            'recipient_count' => $recipients,
            'sent_count' => $sent,
            'remaining_count' => max(0, $recipients - $sent - $failed),
            'failed_count' => $failed,
            'opened_count' => $opened,
            'clicked_count' => $clicked,
            'unsubscribed_count' => (int) ($campaign->unsubscribed_count ?? 0),
            'delivery_rate' => $this->rate($sent, $sent + $failed),
            'open_rate' => $channel?->channel === 'email' && data_get($channel->configuration, 'track_opens', true)
                ? $this->rate($opened, $sent)
                : null,
            'click_rate' => $this->rate($clicked, $sent),
            'daily_recipient_limit' => $campaign->daily_recipient_limit,
            'hourly_recipient_limit' => $campaign->hourly_recipient_limit,
            'sending_schedule' => $campaign->sending_schedule,
            'scheduled_at' => $campaign->scheduled_at?->toISOString(),
            'started_at' => $campaign->started_at?->toISOString(),
            'completed_at' => $campaign->completed_at?->toISOString(),
            'created_at' => $campaign->created_at?->toISOString(),
            'updated_at' => $campaign->updated_at?->toISOString(),
        ];
    }

    private function recentIssues(Builder $campaigns): array
    {
        return MarketingCampaignRecipient::query()
            ->whereIn('campaign_id', (clone $campaigns)->select('id'))
            ->whereIn('status', ['failed', 'skipped'])
            ->with('campaign:id,name')
            ->latest('failed_at')
            ->limit(10)
            ->get()
            ->map(fn (MarketingCampaignRecipient $recipient): array => [
                'id' => $recipient->id,
                'campaign' => $recipient->campaign?->name,
                'recipient' => $recipient->name ?: $recipient->email ?: $recipient->phone ?: $recipient->whatsapp_number ?: 'Unknown recipient',
                'status' => $recipient->status,
                'reason' => $recipient->error_message ?: 'No error details were recorded.',
                'failed_at' => $recipient->failed_at?->toISOString(),
            ])
            ->all();
    }

    private function senderAccountId(MarketingCampaign $campaign): int
    {
        $channel = $campaign->channels->firstWhere('is_enabled', true)?->channel
            ?? $campaign->channels->first()?->channel;

        if (! $channel) {
            return 0;
        }

        return (int) (
            data_get($campaign->tracking, "resolved_sender_accounts.{$channel}")
            ?: data_get($campaign->tracking, "sender_accounts.{$channel}")
        );
    }

    private function messageHasLinks(string $content): bool
    {
        return preg_match('/(?:href\s*=\s*["\'][^"\']+["\']|https?:\/\/[^\s<]+)/i', $content) === 1;
    }

    private function rate(int $count, int $total): float
    {
        return $total > 0 ? round(($count / $total) * 100, 1) : 0;
    }
}
