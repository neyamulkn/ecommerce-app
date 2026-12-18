<?php

namespace Modules\Marketing\Listeners;

use App\Events\ShortLinkClicked;
use App\Models\ShortLink;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Models\MarketingEvent;

class RecordMarketingShortLinkClick
{
    public function handle(ShortLinkClicked $event): void
    {
        $shortLink = ShortLink::query()->find($event->shortLinkId);

        if (! $shortLink || $shortLink->purpose !== ShortLink::PURPOSE_SYSTEM) {
            return;
        }

        $recipient = $shortLink->linkable;

        if (! $recipient instanceof MarketingCampaignRecipient) {
            return;
        }

        MarketingEvent::query()->firstOrCreate(
            [
                'campaign_id' => $recipient->campaign_id,
                'marketing_recipient_id' => $recipient->id,
                'event_type' => 'clicked',
            ],
            [
                'customer_id' => $recipient->customer_id,
                'source_type' => $recipient->source_type,
                'source_id' => $recipient->source_id,
                'metadata' => [
                    'url' => $shortLink->destination_url,
                    'channel' => $shortLink->channel,
                ],
                'occurred_at' => now(),
            ],
        );
    }
}
