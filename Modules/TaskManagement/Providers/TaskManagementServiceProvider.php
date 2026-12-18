<?php

namespace Modules\TaskManagement\Providers;

use Illuminate\Support\ServiceProvider;

class TaskManagementServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__ . '/../Config/config.php', 'task-management');
    }

    public function boot(): void
    {
        //
    }
}