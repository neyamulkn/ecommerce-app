<?php

namespace Modules\Conversations\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Services\MessageService;

class SendMessageJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 30;

    public function __construct(public readonly int $messageId)
    {
    }

    public function handle(MessageService $service): void
    {
        $message = ConversationMessage::find($this->messageId);

        if (! $message) {
            return;
        }

        $service->dispatch($message);
    }
}
