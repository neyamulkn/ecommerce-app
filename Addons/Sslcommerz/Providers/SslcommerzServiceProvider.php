<?php

namespace Addons\Sslcommerz\Providers;

use Addons\Sslcommerz\Services\SslcommerzGateway;
use Addons\Sslcommerz\Services\SslcommerzSettings;
use App\Contracts\Payments\PaymentGateway;
use Illuminate\Support\ServiceProvider;

class SslcommerzServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(SslcommerzSettings::class);
        $this->app->tag([SslcommerzGateway::class], PaymentGateway::TAG);
    }
}
