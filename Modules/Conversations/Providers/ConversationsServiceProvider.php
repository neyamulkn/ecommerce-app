<?php

namespace Modules\Conversations\Providers;

use App\Contracts\Inbox\InboxProvider;
use Illuminate\Support\ServiceProvider;
use Modules\Conversations\Console\Commands\ProcessConversationAutomations;
use Modules\Conversations\Inbox\ConversationInboxProvider;

class ConversationsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../Config/config.php', 'conversations');
        $this->app->tag([ConversationInboxProvider::class], InboxProvider::TAG);
    }

    public function boot(): void
    {
        $this->commands([ProcessConversationAutomations::class]);
    }
}
