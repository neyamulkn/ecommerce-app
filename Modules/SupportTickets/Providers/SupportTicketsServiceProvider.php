<?php

namespace Modules\SupportTickets\Providers;

use App\Contracts\Inbox\InboxProvider;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Modules\SupportTickets\Console\Commands\CloseResolvedSupportTickets;
use Modules\SupportTickets\Console\Commands\ProcessSupportTicketSla;
use Modules\SupportTickets\Inbox\SupportTicketInboxProvider;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Policies\SupportTicketPolicy;

class SupportTicketsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'support-tickets');
        $this->app->tag([SupportTicketInboxProvider::class], InboxProvider::TAG);
    }

    public function boot(): void
    {
        Gate::policy(SupportTicket::class, SupportTicketPolicy::class);

        if ($this->app->runningInConsole()) {
            $this->commands([
                CloseResolvedSupportTickets::class,
                ProcessSupportTicketSla::class,
            ]);
        }
    }
}
