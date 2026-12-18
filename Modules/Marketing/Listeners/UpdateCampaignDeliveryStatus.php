<?php

namespace Modules\Marketing\Listeners;

use App\Events\NotificationDeliveryStatusChanged;
use App\Models\NotificationDelivery;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Services\MarketingCampaignProgressService;

class UpdateCampaignDeliveryStatus
{
    public function __construct(private readonly MarketingCampaignProgressService $progress) {}

    public function handle(NotificationDeliveryStatusChanged $event): void
    {
        $delivery = NotificationDelivery::query()->with('notification')->find($event->deliveryId);
        $notification = $delivery?->notification;
        $recipientId = (int) data_get($notification?->data, 'marketing_recipient_id', 0);
        $campaignId = (int) data_get($notification?->data, 'campaign_id', 0);

        if (! $delivery || ! $recipientId || ! $campaignId) {
            return;
        }

        $recipient = MarketingCampaignRecipient::query()
            ->whereKey($recipientId)
            ->where('campaign_id', $campaignId)
            ->first();

        if (! $recipient) {
            return;
        }

        if ($delivery->status === NotificationDelivery::STATUS_PENDING) {
            $recipient->update(['status' => 'queued']);

            return;
        }

        $status = match ($delivery->status) {
            NotificationDelivery::STATUS_SENT => 'sent',
            NotificationDelivery::STATUS_FAILED => 'failed',
            default => 'skipped',
        };
        $recipient->update([
            'status' => $status,
            'sent_at' => $status === 'sent' ? now() : null,
            'failed_at' => $status === 'sent' ? null : now(),
            'error_message' => $delivery->error_message,
        ]);

        $campaign = MarketingCampaign::query()->find($campaignId);

        if ($campaign) {
            $this->progress->refresh($campaign);
        }
    }
}
