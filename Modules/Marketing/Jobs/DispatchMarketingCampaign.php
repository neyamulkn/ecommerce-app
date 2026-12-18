<?php

namespace Modules\Marketing\Jobs;

use App\Services\Queue\QueueDispatchService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Services\MarketingCampaignProgressService;
use Modules\Marketing\Services\MarketingCampaignService;
use Throwable;

class DispatchMarketingCampaign implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 900;

    public int $tries = 3;

    public int $maxExceptions = 3;

    public int $uniqueFor = 3600;

    public function __construct(public readonly int $campaignId) {}

    public function uniqueId(): string
    {
        return (string) $this->campaignId;
    }

    public function handle(
        MarketingCampaignService $campaigns,
        MarketingCampaignProgressService $progress,
    ): void {
        $campaign = MarketingCampaign::query()->with(['audience', 'channels'])->find($this->campaignId);

        if (! $campaign || ! in_array($campaign->status, ['queued', 'processing'], true)) {
            return;
        }

        $campaign->update(['status' => 'processing', 'started_at' => $campaign->started_at ?? now()]);
        $campaigns->snapshotRecipients($campaign);
        $sender = $campaigns->lockSender($campaign);

        if (! $sender) {
            $tracking = (array) $campaign->tracking;
            $tracking['sender_error'] = 'The campaign sender is unavailable.';
            $campaign->update(['status' => 'paused', 'tracking' => $tracking]);

            return;
        }

        Cache::lock("marketing-sender-dispatch:{$sender->id}", 900)->block(
            10,
            fn () => $this->dispatchBatches($campaign, $progress),
        );

        $progress->refresh($campaign);
    }

    private function dispatchBatches(
        MarketingCampaign $campaign,
        MarketingCampaignProgressService $progress,
    ): void {
        $remainingCapacity = $progress->remainingCapacity($campaign);

        MarketingCampaignRecipient::query()
            ->where('campaign_id', $campaign->id)
            ->where('status', 'pending')
            ->where(function ($query): void {
                $query->whereNull('available_at')->orWhere('available_at', '<=', now());
            })
            ->select('id')
            ->chunkById(100, function ($recipients) use ($campaign, &$remainingCapacity): bool {
                if (! in_array($campaign->refresh()->status, ['queued', 'processing'], true)) {
                    return false;
                }

                if ($remainingCapacity === 0) {
                    return false;
                }

                $selected = $remainingCapacity === null
                    ? $recipients
                    : $recipients->take($remainingCapacity);
                $recipientIds = $selected->pluck('id')->map(fn ($id): int => (int) $id)->all();
                $claimed = MarketingCampaignRecipient::query()
                    ->whereIn('id', $recipientIds)
                    ->where('status', 'pending')
                    ->update([
                        'status' => 'batched',
                        'queued_at' => now(),
                        'available_at' => null,
                    ]);

                if ($claimed === 0) {
                    return true;
                }

                try {
                    QueueDispatchService::dispatch(
                        feature: 'marketing_campaign',
                        job: new ProcessMarketingCampaignBatch($campaign->id, $recipientIds),
                        createdBy: $campaign->created_by,
                        allowSyncFallback: false,
                    );
                } catch (Throwable $exception) {
                    MarketingCampaignRecipient::query()
                        ->whereIn('id', $recipientIds)
                        ->where('status', 'batched')
                        ->update(['status' => 'pending', 'queued_at' => null]);

                    throw $exception;
                }

                if ($remainingCapacity !== null) {
                    $remainingCapacity = max(0, $remainingCapacity - $claimed);
                }

                return $remainingCapacity !== 0;
            });

    }

    public function backoff(): array
    {
        return [60, 300, 900];
    }

    public function failed(Throwable $exception): void
    {
        $campaign = MarketingCampaign::query()->find($this->campaignId);

        if (! $campaign || $campaign->status === 'paused') {
            return;
        }

        $tracking = (array) $campaign->tracking;
        $tracking['queue_error'] = mb_substr($exception->getMessage(), 0, 1000);
        $campaign->update([
            'status' => 'failed',
            'failed_count' => $campaign->recipients()->whereIn('status', ['failed', 'skipped'])->count(),
            'tracking' => $tracking,
        ]);
    }
}
