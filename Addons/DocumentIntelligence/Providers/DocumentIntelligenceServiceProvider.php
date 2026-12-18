<?php

namespace Addons\DocumentIntelligence\Providers;

use Illuminate\Support\ServiceProvider;

class DocumentIntelligenceServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../Config/config.php', 'document-intelligence');
    }

    public function boot(): void
    {
        //
    }
}
