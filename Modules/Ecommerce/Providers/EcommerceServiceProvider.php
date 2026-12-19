<?php

namespace Modules\Ecommerce\Providers;

use App\Contracts\Payments\PaymentGateway;
use App\Contracts\PublicSettingsProvider;
use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\Invoice;
use App\Services\CacheManagementService;
use App\Support\ScheduledCommand;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Modules\Ecommerce\Console\CheckOnlinePayments;
use Modules\Ecommerce\Console\RefreshCourierParcels;
use Modules\Ecommerce\Contracts\CourierProvider;
use Modules\Ecommerce\Contracts\SellerShippingPolicy;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Services\DemoCourier;
use Modules\Ecommerce\Services\DemoPaymentGateway;
use Modules\Ecommerce\Services\EcommerceInvoiceObserver;
use Modules\Ecommerce\Services\EcommercePublicSettings;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\Ecommerce\Services\SingleStoreShippingPolicy;

class EcommerceServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'ecommerce');
        $this->app->tag([EcommercePublicSettings::class], PublicSettingsProvider::TAG);
        $this->app->tag([DemoCourier::class], CourierProvider::TAG);
        $this->app->tag([DemoPaymentGateway::class], PaymentGateway::TAG);
        $this->app->bindIf(SellerShippingPolicy::class, SingleStoreShippingPolicy::class);
        config()->set(
            'notification_events.modules.ecommerce',
            config('ecommerce.notification_events', []),
        );
        $this->app->scoped(
            EcommerceSettingsService::class,
            fn (): EcommerceSettingsService => new EcommerceSettingsService,
        );
    }

    public function boot(): void
    {
        EcommerceCoupon::saving(function (EcommerceCoupon $coupon): void {
            if ($coupon->created_by_type !== 'seller'
                || ! $coupon->is_active
                || ($coupon->exists
                    && $coupon->getOriginal('is_active')
                    && $coupon->getOriginal('created_by_type') === 'seller'
                    && (int) $coupon->getOriginal('created_by_id') === (int) $coupon->created_by_id)) {
                return;
            }

            Event::dispatch('seller.coupon.activating', [[
                'seller_id' => (int) $coupon->created_by_id,
                'coupon_id' => $coupon->exists ? (int) $coupon->id : null,
            ]]);
        });

        InstalledPackage::saved(function (InstalledPackage $module): void {
            if ($module->slug === 'ecommerce') {
                EcommerceSettingsService::forgetSharedCache();
                // The storefront's site settings carry the product card settings: let browsers refresh them.
                CacheManagementService::touchSettingsVersion();
            }
        });
        InstalledPackage::deleted(function (InstalledPackage $module): void {
            if ($module->slug === 'ecommerce') {
                EcommerceSettingsService::forgetSharedCache();
            }
        });

        Relation::morphMap([
            EcommerceOrder::MORPH_CLASS => EcommerceOrder::class,
            EcommerceOrderItem::MORPH_CLASS => EcommerceOrderItem::class,
        ]);

        Invoice::observe(EcommerceInvoiceObserver::class);

        if ($this->app->runningInConsole()) {
            $this->commands([RefreshCourierParcels::class, CheckOnlinePayments::class]);
        }
        $this->app->booted(function (): void {
            ScheduledCommand::register('ecommerce:refresh-courier-parcels')->everyThirtyMinutes()->withoutOverlapping();
            ScheduledCommand::register('ecommerce:check-online-payments')->everyFiveMinutes()->withoutOverlapping();
        });

        // Customer lists, audiences and CRM segment on when a customer last ordered.
        Event::listen('ecommerce.order.placed', function (EcommerceOrder $order): void {
            if ($order->customer_id) {
                Customer::query()->whereKey($order->customer_id)
                    ->update(['last_order_at' => $order->placed_at ?? now()]);
            }
        });
    }
}
