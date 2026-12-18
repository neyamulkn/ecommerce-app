<?php

namespace Modules\Marketing\Jobs;

use App\Models\NewsletterSubscriber;
use App\Models\NotificationDelivery;
use App\Services\NotificationService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Services\MarketingCampaignProgressService;
use Modules\Marketing\Services\MarketingEmailTrackingService;
use Modules\Marketing\Services\MarketingMessageContentService;
use Modules\Marketing\Services\MarketingSettingsService;
use Modules\Marketing\Services\MarketingUnsubscribeService;
use Throwable;

class ProcessMarketingCampaignBatch implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 300;

    public int $tries = 3;

    public int $maxExceptions = 3;

    public function __construct(
        public readonly int $campaignId,
        public readonly array $recipientIds,
    ) {}

    public function handle(
        MarketingSettingsService $settings,
        MarketingMessageContentService $messages,
        NotificationService $notifications,
        MarketingCampaignProgressService $progress,
        MarketingEmailTrackingService $emailTracking,
        MarketingUnsubscribeService $unsubscribes,
    ): void {
        $campaign = MarketingCampaign::query()->with('channels')->find($this->campaignId);

        if (! $campaign || $campaign->status !== 'processing') {
            return;
        }

        $recipients = MarketingCampaignRecipient::query()
            ->where('campaign_id', $campaign->id)
            ->whereIn('id', $this->recipientIds)
            ->whereIn('status', ['pending', 'batched'])
            ->orderBy('id')
            ->get();
        $dailyFrequencyLimit = $settings->dailyFrequencyLimit();
        $frequencyAvailableAt = $settings->nextAllowedAt(
            now(business_timezone())->addDay()->startOfDay()->utc(),
            $campaign->sending_schedule,
        );
        $suppressedEmails = $unsubscribes->suppressedContacts('email', $recipients->pluck('email')->all());
        $newsletterRecipients = $recipients->where('source_type', 'newsletter');
        if ($newsletterRecipients->isNotEmpty()) {
            $currentEmails = NewsletterSubscriber::query()
                ->whereIn('id', $newsletterRecipients->pluck('source_id'))
                ->whereNull('unsubscribed_at')
                ->pluck('email', 'id');
            foreach ($newsletterRecipients as $recipient) {
                if ($currentEmails->get($recipient->source_id) !== $recipient->email) {
                    $suppressedEmails[] = mb_strtolower(trim((string) $recipient->email));
                }
            }
        }

        foreach ($recipients as $recipient) {
            $isProcessing = MarketingCampaign::query()
                ->whereKey($campaign->id)
                ->where('status', 'processing')
                ->exists();

            if (! $isProcessing) {
                break;
            }

            $this->dispatchRecipient(
                $campaign,
                $recipient,
                $dailyFrequencyLimit,
                $frequencyAvailableAt,
                $messages,
                $notifications,
                $emailTracking,
                $unsubscribes,
                $suppressedEmails,
            );
        }

        $progress->refresh($campaign);
    }

    public function backoff(): array
    {
        return [60, 300, 900];
    }

    public function failed(Throwable $exception): void
    {
        MarketingCampaignRecipient::query()
            ->where('campaign_id', $this->campaignId)
            ->whereIn('id', $this->recipientIds)
            ->whereIn('status', ['pending', 'batched'])
            ->update([
                'status' => 'failed',
                'failed_at' => now(),
                'error_message' => mb_substr($exception->getMessage(), 0, 1000),
            ]);

        $campaign = MarketingCampaign::query()->find($this->campaignId);

        if ($campaign) {
            app(MarketingCampaignProgressService::class)->refresh($campaign);
        }
    }

    private function dispatchRecipient(
        MarketingCampaign $campaign,
        MarketingCampaignRecipient $recipient,
        int $dailyFrequencyLimit,
        Carbon $frequencyAvailableAt,
        MarketingMessageContentService $messages,
        NotificationService $notifications,
        MarketingEmailTrackingService $emailTracking,
        MarketingUnsubscribeService $unsubscribes,
        array $suppressedEmails,
    ): void {
        try {
            $channel = $campaign->channels->firstWhere('is_enabled', true);

            if ($channel?->channel === 'email' && $unsubscribes->contains($suppressedEmails, 'email', $recipient->email)) {
                $recipient->update([
                    'status' => 'skipped',
                    'failed_at' => now(),
                    'error_message' => 'Recipient unsubscribed from marketing emails.',
                ]);

                return;
            }

            $localNow = now(business_timezone());
            $queuedAt = $recipient->queued_at ?? now();
            $recentCampaigns = MarketingCampaignRecipient::query()
                ->when(
                    $recipient->customer_id,
                    fn ($query, int $customerId) => $query->where('customer_id', $customerId),
                    fn ($query) => $query
                        ->where('source_type', $recipient->source_type)
                        ->where('source_id', $recipient->source_id),
                )
                ->where('id', '!=', $recipient->id)
                ->whereBetween('queued_at', [
                    $localNow->copy()->startOfDay()->utc(),
                    $localNow->copy()->endOfDay()->utc(),
                ])
                ->where(function ($query) use ($queuedAt, $recipient): void {
                    $query->whereIn('status', ['queued', 'sent'])
                        ->orWhere(function ($reservation) use ($queuedAt, $recipient): void {
                            $reservation->where('status', 'batched')
                                ->where(function ($priority) use ($queuedAt, $recipient): void {
                                    $priority->where('queued_at', '<', $queuedAt)
                                        ->orWhere(function ($tie) use ($queuedAt, $recipient): void {
                                            $tie->where('queued_at', $queuedAt)
                                                ->where('id', '<', $recipient->id);
                                        });
                                });
                        });
                })
                ->count();

            if ($recentCampaigns >= $dailyFrequencyLimit) {
                $recipient->update([
                    'status' => 'pending',
                    'queued_at' => null,
                    'available_at' => $frequencyAvailableAt,
                    'failed_at' => null,
                    'error_message' => null,
                ]);

                return;
            }

            $notificationIds = $this->deliverChannels(
                $campaign,
                $recipient,
                $messages,
                $notifications,
                $emailTracking,
                $unsubscribes,
            );
            $this->updateRecipientStatus($recipient, $notificationIds);
        } catch (Throwable $exception) {
            report($exception);
            $recipient->update([
                'status' => 'failed',
                'failed_at' => now(),
                'error_message' => mb_substr($exception->getMessage(), 0, 1000),
            ]);
        }
    }

    private function deliverChannels(
        MarketingCampaign $campaign,
        MarketingCampaignRecipient $recipient,
        MarketingMessageContentService $messages,
        NotificationService $notifications,
        MarketingEmailTrackingService $emailTracking,
        MarketingUnsubscribeService $unsubscribes,
    ): array {
        $notificationIds = [];

        foreach ($campaign->channels->where('is_enabled', true) as $channel) {
            $address = match ($channel->channel) {
                'email' => $recipient->email,
                'sms' => $recipient->phone,
                'whatsapp' => $recipient->whatsapp_number ?: $recipient->phone,
                default => null,
            };

            if (! $address) {
                continue;
            }

            $content = $channel->channel === 'email'
                ? $messages->personalizeEmail($channel->content, $recipient->name)
                : $messages->personalizeText($channel->content, $recipient->name);
            $unsubscribeUrl = null;
            if ($channel->channel === 'email') {
                $content = $emailTracking->prepare(
                    $content,
                    $recipient,
                    trackClicks: (bool) data_get($channel->configuration, 'track_clicks', true),
                    createdBy: $campaign->created_by,
                    trackOpens: (bool) data_get($channel->configuration, 'track_opens', true),
                );
                $prepared = $unsubscribes->prepareEmail(
                    $content,
                    $recipient,
                    (bool) data_get($channel->configuration, 'unsubscribe_enabled', false),
                    data_get($channel->configuration, 'unsubscribe_message'),
                    data_get($channel->configuration, 'unsubscribe_link_label'),
                );
                $content = $prepared['html'];
                $unsubscribeUrl = $prepared['url'];
            } elseif ((bool) data_get($channel->configuration, 'track_clicks', false)) {
                $content = $emailTracking->prepareText(
                    $content,
                    $recipient,
                    $channel->channel,
                    $campaign->created_by,
                );
            }
            $message = $channel->channel === 'email' ? $messages->toPlainText($content) : $content;
            $subject = $messages->personalizeText($channel->subject ?: $campaign->name, $recipient->name);
            $payload = $this->notificationPayload(
                $campaign,
                $recipient,
                $channel,
                $address,
                $subject,
                $content,
                $unsubscribeUrl,
            );
            $notification = $notifications->send(
                type: 'marketing_campaign',
                title: $subject,
                message: $message,
                recipientIds: null,
                notifiable: $campaign,
                data: array_filter($payload, fn ($value) => $value !== null),
                createdBy: $campaign->created_by,
                channels: [$channel->channel],
                idempotencyKey: "marketing:{$campaign->id}:recipient:{$recipient->id}:channel:{$channel->channel}",
            );
            $notificationIds[] = $notification->id;
        }

        return $notificationIds;
    }

    private function notificationPayload(
        MarketingCampaign $campaign,
        MarketingCampaignRecipient $recipient,
        object $channel,
        string $address,
        string $subject,
        string $content,
        ?string $unsubscribeUrl,
    ): array {
        return [
            'campaign_id' => $campaign->id,
            'campaign_public_id' => $campaign->public_id,
            'marketing_recipient_id' => $recipient->id,
            'customer_id' => $recipient->customer_id,
            'recipient_source' => $recipient->source_type,
            'recipient_source_id' => $recipient->source_id,
            'notification_usage' => 'marketing',
            'sender_account_id' => data_get(
                $campaign->tracking,
                "resolved_sender_accounts.{$channel->channel}",
            ),
            'sender_account_locked' => true,
            'email_to' => $channel->channel === 'email' ? $address : null,
            'email_subject' => $subject,
            'email_html' => $channel->channel === 'email' ? $content : null,
            'email_list_unsubscribe_url' => $channel->channel === 'email' ? $unsubscribeUrl : null,
            'sms_to' => $channel->channel === 'sms' ? $address : null,
            'whatsapp_to' => $channel->channel === 'whatsapp' ? $address : null,
            'whatsapp_template' => $channel->channel === 'whatsapp' ? $channel->template_key : null,
            'whatsapp_template_parameters' => $channel->channel === 'whatsapp' ? [$content] : null,
        ];
    }

    private function updateRecipientStatus(MarketingCampaignRecipient $recipient, array $notificationIds): void
    {
        $deliveryStatuses = NotificationDelivery::query()
            ->whereIn('notification_id', $notificationIds)
            ->pluck('status');
        $hasPending = $deliveryStatuses->contains(NotificationDelivery::STATUS_PENDING);
        $hasSent = $deliveryStatuses->contains(NotificationDelivery::STATUS_SENT);
        $hasFailed = $deliveryStatuses->contains(NotificationDelivery::STATUS_FAILED);
        $status = $notificationIds === []
            ? 'skipped'
            : ($hasPending ? 'queued' : ($hasSent ? 'sent' : ($hasFailed ? 'failed' : 'skipped')));

        $recipient->update([
            'notification_id' => $notificationIds === [] ? null : end($notificationIds),
            'status' => $status,
            'queued_at' => $recipient->queued_at ?? now(),
            'sent_at' => $status === 'sent' ? now() : null,
            'failed_at' => in_array($status, ['failed', 'skipped'], true) ? now() : null,
            'error_message' => $notificationIds === [] ? 'No deliverable address for the selected channels.' : null,
        ]);
    }
}
