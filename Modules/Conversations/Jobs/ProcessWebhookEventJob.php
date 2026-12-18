<?php

namespace Modules\Conversations\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Services\WebhookService;

class ProcessWebhookEventJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 30;

    public function __construct(
        public readonly array $entry,
        public readonly int $accountId,
    ) {
    }

    public function handle(WebhookService $service): void
    {
        $account = ChannelAccount::find($this->accountId);

        if (! $account) {
            return;
        }

        $service->handleEntry($this->entry, $account);
    }
}
