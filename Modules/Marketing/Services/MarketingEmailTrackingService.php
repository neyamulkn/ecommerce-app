<?php

namespace Modules\Marketing\Services;

use App\Services\ShortLinks\ShortLinkService;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Models\MarketingEvent;

final class MarketingEmailTrackingService
{
    public function __construct(private readonly ShortLinkService $shortLinks) {}

    public function prepare(
        string $html,
        MarketingCampaignRecipient $recipient,
        bool $trackClicks = true,
        ?int $createdBy = null,
        bool $trackOpens = true,
    ): string {
        if ($trackClicks) {
            $html = $this->linkifyPlainTextUrls($html);
            $html = preg_replace_callback(
                '/(<a\b[^>]*\bhref\s*=\s*)(["\'])(.*?)\2/i',
                function (array $match) use ($recipient, $createdBy): string {
                    $target = html_entity_decode($match[3], ENT_QUOTES | ENT_HTML5, 'UTF-8');

                    if (! $this->isTrackableUrl($target)) {
                        return $match[0];
                    }

                    $shortLink = $this->shortLinks->createTracked($target, $recipient, 'email', $createdBy);

                    return $match[1].$match[2].e($this->shortLinks->shortUrl($shortLink)).$match[2];
                },
                $html,
            ) ?? $html;
        }

        if (! $trackOpens) {
            return $html;
        }

        $pixelUrl = route('marketing.email.open', ['token' => $recipient->tracking_token]);

        return $html.'<img src="'.e($pixelUrl).'" width="1" height="1" alt="" style="display:none;width:1px;height:1px;">';
    }

    public function prepareText(
        string $text,
        MarketingCampaignRecipient $recipient,
        string $channel,
        ?int $createdBy = null,
    ): string {
        return preg_replace_callback('/https?:\/\/[^\s<>]+/i', function (array $match) use ($recipient, $channel, $createdBy): string {
            $target = rtrim($match[0], '.,!?;:)');
            $suffix = substr($match[0], strlen($target));
            $shortLink = $this->shortLinks->createTracked($target, $recipient, $channel, $createdBy);

            return $this->shortLinks->shortUrl($shortLink).$suffix;
        }, $text) ?? $text;
    }

    public function recordOpen(MarketingCampaignRecipient $recipient): void
    {
        $this->record($recipient, 'opened');
    }

    private function record(MarketingCampaignRecipient $recipient, string $eventType, array $metadata = []): void
    {
        MarketingEvent::query()->firstOrCreate(
            [
                'campaign_id' => $recipient->campaign_id,
                'marketing_recipient_id' => $recipient->id,
                'event_type' => $eventType,
            ],
            [
                'customer_id' => $recipient->customer_id,
                'source_type' => $recipient->source_type,
                'source_id' => $recipient->source_id,
                'metadata' => $metadata ?: null,
                'occurred_at' => now(),
            ],
        );
    }

    private function isTrackableUrl(string $url): bool
    {
        return filter_var($url, FILTER_VALIDATE_URL) !== false
            && in_array(strtolower((string) parse_url($url, PHP_URL_SCHEME)), ['http', 'https'], true);
    }

    private function linkifyPlainTextUrls(string $html): string
    {
        $parts = preg_split('/(<a\b[^>]*>.*?<\/a>)/is', $html, -1, PREG_SPLIT_DELIM_CAPTURE);

        if ($parts === false) {
            return $html;
        }

        foreach ($parts as $index => $part) {
            if ($index % 2 === 1) {
                continue;
            }

            $parts[$index] = preg_replace_callback(
                '/(<[^>]+>)|(https?:\/\/[^\s<]+)/i',
                function (array $match): string {
                    if (str_starts_with($match[0], '<')) {
                        return $match[0];
                    }

                    $target = rtrim($match[0], '.,!?;:)');
                    $suffix = substr($match[0], strlen($target));
                    $decodedTarget = html_entity_decode($target, ENT_QUOTES | ENT_HTML5, 'UTF-8');

                    if (! $this->isTrackableUrl($decodedTarget)) {
                        return $match[0];
                    }

                    return '<a href="'.e($decodedTarget).'">'.$target.'</a>'.$suffix;
                },
                $part,
            ) ?? $part;
        }

        return implode('', $parts);
    }
}
