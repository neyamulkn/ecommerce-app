<?php

namespace Modules\MultiVendor\Providers;

use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Modules\Ecommerce\Contracts\SellerShippingPolicy;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\MultiVendor\Services\MarketplaceShippingPolicy;
use Modules\Ecommerce\Models\EcommerceReturn;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Contracts\SellerEntitlementResolver;
use Modules\MultiVendor\Http\Middleware\EnsureSellerPermission;
use Modules\MultiVendor\Services\DefaultSellerCommissionBenefitResolver;
use Modules\MultiVendor\Services\DefaultSellerEntitlementResolver;
use Modules\MultiVendor\Services\SellerCommercialEntitlementGuard;
use Modules\MultiVendor\Services\SellerCommissionRegistry;
use Modules\MultiVendor\Services\SellerLedgerService;
use Modules\MultiVendor\Services\SellerOrderFulfillmentService;
use Modules\MultiVendor\Services\SellerOrderProjectionService;
use Modules\MultiVendor\Services\SellerProductPublishingGuard;
use Modules\MultiVendor\Services\SellerReturnProjectionService;

class MultiVendorServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'multi-vendor');
        $this->app->singleton(SellerCommissionRegistry::class);
        $this->app->bind(SellerShippingPolicy::class, MarketplaceShippingPolicy::class);
        $this->app->bindIf(
            SellerCommissionBenefitResolver::class,
            DefaultSellerCommissionBenefitResolver::class,
        );
        $this->app->bindIf(
            SellerEntitlementResolver::class,
            DefaultSellerEntitlementResolver::class,
        );
    }

    public function boot(Router $router): void
    {
        $router->aliasMiddleware('seller.permission', EnsureSellerPermission::class);
        $this->loadViewsFrom(__DIR__.'/../Resources/views', 'multi-vendor');

        Event::listen('ecommerce.order.placed', function (EcommerceOrder $order): void {
            app(SellerOrderProjectionService::class)->project($order);
        });
        Event::listen('ecommerce.order.items_cancelled', function (EcommerceOrder $order): void {
            app(SellerOrderProjectionService::class)->project($order);
        });
        Event::listen('ecommerce.order.cancelled', function (EcommerceOrder $order): void {
            app(SellerOrderProjectionService::class)->project($order);
        });

        Event::listen('ecommerce.shipment.changed', function (EcommerceShipment $shipment): void {
            app(SellerOrderFulfillmentService::class)->syncForShipment($shipment);
            app(SellerLedgerService::class)->recordDeliveredShipment($shipment);
        });

        Event::listen('ecommerce.return.created', function (EcommerceReturn $return): void {
            app(SellerReturnProjectionService::class)->project($return);
        });

        Event::listen('ecommerce.return.completed', function (EcommerceReturn $return): void {
            app(SellerLedgerService::class)->reverseCompletedReturn($return);
            // Fresh copy: the ledger loads the order with only a few columns.
            $order = EcommerceOrder::query()->find($return->order_id);
            if ($order) {
                app(SellerOrderProjectionService::class)->project($order);
            }
        });

        Event::listen('ecommerce.product.publishing', function (array $context): void {
            app(SellerProductPublishingGuard::class)->assertCanPublish(
                (int) $context['seller_id'],
                (int) ($context['additional'] ?? 1),
            );
        });

        Event::listen('seller.offer.activating', function (array $context): void {
            app(SellerCommercialEntitlementGuard::class)->assertOfferActivation(
                (int) $context['seller_id'],
                isset($context['offer_id']) ? (int) $context['offer_id'] : null,
            );
        });

        Event::listen('seller.coupon.activating', function (array $context): void {
            app(SellerCommercialEntitlementGuard::class)->assertCouponActivation(
                (int) $context['seller_id'],
                isset($context['coupon_id']) ? (int) $context['coupon_id'] : null,
            );
        });
    }
}
