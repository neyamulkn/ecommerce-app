<?php

namespace Addons\SellerSubscriptions\Providers;

use Addons\SellerSubscriptions\Services\SellerSubscriptionCommissionBenefitResolver;
use Addons\SellerSubscriptions\Services\SellerSubscriptionEntitlementResolver;
use Illuminate\Support\ServiceProvider;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Contracts\SellerEntitlementResolver;

class SellerSubscriptionsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(
            SellerCommissionBenefitResolver::class,
            SellerSubscriptionCommissionBenefitResolver::class,
        );
        $this->app->singleton(SellerSubscriptionEntitlementResolver::class);
        $this->app->singleton(
            SellerEntitlementResolver::class,
            fn ($app): SellerSubscriptionEntitlementResolver => $app->make(SellerSubscriptionEntitlementResolver::class),
        );
    }

    public function boot(): void
    {
        //
    }
}
