<?php

namespace Addons\GoogleSheets\Providers;

use Illuminate\Support\ServiceProvider;

class GoogleSheetsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'google-sheets');
    }

    public function boot(): void
    {
        //
    }
}
