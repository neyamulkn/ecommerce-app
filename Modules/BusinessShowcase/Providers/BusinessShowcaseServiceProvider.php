<?php

namespace Modules\BusinessShowcase\Providers;

use Illuminate\Support\ServiceProvider;

class BusinessShowcaseServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'business-showcase');
    }

    public function boot(): void
    {
        //
    }
}
