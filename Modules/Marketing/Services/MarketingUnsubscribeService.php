<?php

namespace Modules\Marketing\Services;

use App\Models\NewsletterSubscriber;
use Illuminate\Support\Facades\URL;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Models\MarketingEvent;
use Modules\Marketing\Models\MarketingSuppression;

final class MarketingUnsubscribeService
{
    public function __construct(private readonly MarketingSettingsService $settings) {}

    public function enabled(): bool
    {
        return (bool) data_get($this->settings->all(), 'email.unsubscribe_enabled', false);
    }

    public function prepareEmail(
        string $html,
        MarketingCampaignRecipient $recipient,
        ?bool $enabled = null,
        ?string $message = null,
        ?string $linkLabel = null,
    ): array {
        if ($recipient->source_type === 'newsletter') {
            $enabled = true;
        }
        if (! ($enabled ?? $this->enabled())) {
            return ['html' => $html, 'url' => null];
        }

        $url = $recipient->source_type === 'newsletter'
            ? URL::signedRoute('newsletter.unsubscribe', ['subscriber' => $recipient->source_id])
            : route('marketing.unsubscribe.show', ['token' => $recipient->tracking_token]);
        $message = filled($message)
            ? trim($message)
            : 'You are receiving this marketing email from '.config('app.name').'.';
        $linkLabel = filled($linkLabel) ? trim($linkLabel) : 'Unsubscribe';
        $footer = '<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e2e8f0;'.
            'font-family:Arial,sans-serif;font-size:12px;line-height:18px;color:#64748b;text-align:center">'.
            e($message).' '.
            '<a href="'.e($url).'" style="color:#475569;text-decoration:underline">'.e($linkLabel).'</a>'.
            '</div>';

        return ['html' => $html.$footer, 'url' => $url];
    }

    public function unsubscribe(MarketingCampaignRecipient $recipient): MarketingSuppression
    {
        $contact = $this->normalize('email', $recipient->email);

        abort_if($contact === null, 404);

        NewsletterSubscriber::where('email', $contact)->whereNull('unsubscribed_at')->update(['unsubscribed_at' => now()]);

        $suppression = MarketingSuppression::query()->updateOrCreate(
            ['channel' => 'email', 'contact' => $contact],
            [
                'customer_id' => $recipient->customer_id,
                'source_type' => $recipient->source_type,
                'source_id' => $recipient->source_id,
                'reason' => 'unsubscribed',
                'unsubscribed_at' => now(),
            ],
        );

        MarketingEvent::query()->firstOrCreate(
            [
                'campaign_id' => $recipient->campaign_id,
                'marketing_recipient_id' => $recipient->id,
                'event_type' => 'unsubscribed',
            ],
            [
                'customer_id' => $recipient->customer_id,
                'source_type' => $recipient->source_type,
                'source_id' => $recipient->source_id,
                'occurred_at' => now(),
            ],
        );

        return $suppression;
    }

    public function isSuppressed(string $channel, ?string $contact): bool
    {
        $contact = $this->normalize($channel, $contact);

        return $contact !== null && $this->contains($this->suppressedContacts($channel, [$contact]), $channel, $contact);
    }

    public function suppressedContacts(string $channel, array $contacts): array
    {
        $contacts = collect($contacts)
            ->map(fn ($contact): ?string => $this->normalize($channel, $contact))
            ->filter()
            ->unique()
            ->values();

        if ($contacts->isEmpty()) {
            return [];
        }

        $suppressed = MarketingSuppression::query()
            ->where('channel', $channel)
            ->whereIn('contact', $contacts)
            ->pluck('contact')
            ->all();
        if ($channel === 'email') {
            $suppressed = array_merge($suppressed, NewsletterSubscriber::query()->whereIn('email', $contacts)->whereNotNull('unsubscribed_at')->pluck('email')->all());
        }

        return array_values(array_unique($suppressed));
    }

    public function contains(array $suppressedContacts, string $channel, ?string $contact): bool
    {
        $contact = $this->normalize($channel, $contact);

        return $contact !== null && in_array($contact, $suppressedContacts, true);
    }

    private function normalize(string $channel, ?string $contact): ?string
    {
        $contact = trim((string) $contact);

        if ($contact === '') {
            return null;
        }

        return $channel === 'email' ? mb_strtolower($contact) : $contact;
    }
}
