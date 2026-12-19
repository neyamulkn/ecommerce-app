<?php

namespace Addons\SteadfastCourier\Providers;

use Addons\SteadfastCourier\Services\SteadfastCourier;
use Addons\SteadfastCourier\Services\SteadfastSettings;
use Illuminate\Support\ServiceProvider;
use Modules\Ecommerce\Contracts\CourierProvider;

class SteadfastCourierServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(SteadfastSettings::class);
        $this->app->tag([SteadfastCourier::class], CourierProvider::TAG);
    }
}
