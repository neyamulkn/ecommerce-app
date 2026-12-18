<?php

namespace Modules\Marketing\Console;

use App\Services\Queue\QueueDispatchService;
use Illuminate\Console\Command;
use Modules\Marketing\Jobs\DispatchMarketingCampaign;
use Modules\Marketing\Models\MarketingCampaign;

class DispatchDueCampaigns extends Command
{
    protected $signature = 'marketing:dispatch-due';

    protected $description = 'Queue scheduled marketing campaigns that are due.';

    public function handle(): int
    {
        MarketingCampaign::query()->where('status', 'scheduled')->where('scheduled_at', '<=', now())
            ->chunkById(100, function ($campaigns): void {
                foreach ($campaigns as $campaign) {
                    $claimed = MarketingCampaign::query()
                        ->whereKey($campaign->id)
                        ->where('status', 'scheduled')
                        ->where('scheduled_at', '<=', now())
                        ->update(['status' => 'queued']);

                    if ($claimed === 0) {
                        continue;
                    }

                    try {
                        QueueDispatchService::dispatch(
                            feature: 'marketing_campaign',
                            job: new DispatchMarketingCampaign($campaign->id),
                            createdBy: $campaign->created_by,
                            allowSyncFallback: false,
                        );
                    } catch (\Throwable $exception) {
                        $campaign->refresh();
                        $tracking = (array) $campaign->tracking;
                        $tracking['queue_error'] = mb_substr($exception->getMessage(), 0, 1000);
                        MarketingCampaign::query()
                            ->whereKey($campaign->id)
                            ->where('status', 'queued')
                            ->update([
                                'status' => 'scheduled',
                                'tracking' => $tracking,
                            ]);
                        report($exception);
                    }
                }
            });

        return self::SUCCESS;
    }
}
