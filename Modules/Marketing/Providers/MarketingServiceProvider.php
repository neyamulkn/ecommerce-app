<?php

namespace Modules\Marketing\Providers;

use App\Events\NotificationDeliveryStatusChanged;
use App\Events\ShortLinkClicked;
use App\Support\ScheduledCommand;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Modules\Marketing\Console\DispatchDueCampaigns;
use Modules\Marketing\Listeners\RecordMarketingShortLinkClick;
use Modules\Marketing\Listeners\UpdateCampaignDeliveryStatus;

class MarketingServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'marketing');
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__.'/../Resources/views', 'marketing');

        Event::listen(NotificationDeliveryStatusChanged::class, UpdateCampaignDeliveryStatus::class);
        Event::listen(ShortLinkClicked::class, RecordMarketingShortLinkClick::class);

        if ($this->app->runningInConsole()) {
            $this->commands([DispatchDueCampaigns::class]);
        }

        $this->app->booted(function (): void {
            ScheduledCommand::register('marketing:dispatch-due')->everyMinute()->withoutOverlapping();
        });
    }
}
