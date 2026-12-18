<?php

namespace Modules\HRM\Providers;

use Illuminate\Support\ServiceProvider;
use Modules\HRM\Console\Commands\AutoGeneratePayroll;
use Modules\HRM\Console\Commands\MarkAbsentEmployees;

class HRMServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'hrm');
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__.'/../Resources/views', 'hrm');
        $this->commands([MarkAbsentEmployees::class, AutoGeneratePayroll::class]);
    }
}
