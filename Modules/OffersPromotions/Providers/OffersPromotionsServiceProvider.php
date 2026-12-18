<?php

namespace Modules\OffersPromotions\Providers;

use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferBenefit;
use Modules\OffersPromotions\Models\OfferCondition;
use Modules\OffersPromotions\Models\OfferItem;
use Modules\OffersPromotions\Models\OfferTarget;
use Modules\OffersPromotions\Services\CashbackRewardService;
use Modules\OffersPromotions\Services\EcommerceOfferEngine;
use Modules\OffersPromotions\Services\EcommercePromotionEngine;
use Modules\OffersPromotions\Services\OfferUsageService;
use Modules\OffersPromotions\Services\PromotionUsageService;

class OffersPromotionsServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../Config/config.php', 'offers-promotions');
        $this->app->scoped(EcommerceOfferEngine::class);
        $this->app->scoped(EcommercePromotionEngine::class);
    }

    public function boot(): void
    {
        $forgetPricingCaches = function (): void {
            $this->app->forgetInstance(EcommerceOfferEngine::class);
            $this->app->forgetInstance(EcommercePromotionEngine::class);
        };

        foreach ([Offer::class, OfferItem::class, OfferTarget::class, OfferCondition::class, OfferBenefit::class] as $model) {
            $model::saved($forgetPricingCaches);
            $model::deleted($forgetPricingCaches);
        }
        Offer::restored($forgetPricingCaches);

        Offer::saving(function (Offer $campaign): void {
            if ($campaign->created_by_type !== 'seller'
                || $campaign->status !== 'active'
                || ($campaign->exists
                    && $campaign->getOriginal('status') === 'active'
                    && $campaign->getOriginal('created_by_type') === 'seller'
                    && (int) $campaign->getOriginal('created_by_id') === (int) $campaign->created_by_id)) {
                return;
            }

            Event::dispatch('seller.offer.activating', [[
                'seller_id' => (int) $campaign->created_by_id,
                'offer_id' => $campaign->exists ? (int) $campaign->id : null,
            ]]);
        });

        Event::listen(
            'ecommerce.storefront.products.extensions',
            fn ($products, $request, $includeDetails, $customer = null): array => app(EcommerceOfferEngine::class)
                ->productExtensions(
                    $products,
                    $customer ?? ($request->user('sanctum') ?? $request->user())?->customer,
                    $includeDetails,
                ),
        );
        Event::listen(
            'ecommerce.pricing.quotes.extensions',
            fn ($lines, $quotes, $request, $customer, $currency): array => app(EcommerceOfferEngine::class)
                ->quoteExtensions($lines, $quotes, $customer, $currency),
        );
        Event::listen(
            'ecommerce.checkout.promotions',
            fn ($items, $customer, $currency, $paymentMethod = null) => app(EcommercePromotionEngine::class)
                ->calculate($items, $customer, $currency, $paymentMethod),
        );
        Event::listen(
            'ecommerce.order.placed',
            function ($order): void {
                app(OfferUsageService::class)->consume($order);
                app(PromotionUsageService::class)->consume($order);
            },
        );
        Event::listen(
            'ecommerce.order.cancelled',
            function ($order): void {
                app(OfferUsageService::class)->release($order);
                app(PromotionUsageService::class)->release($order);
            },
        );
        Event::listen(
            'ecommerce.order.items_cancelled',
            function ($order, $lines): void {
                app(OfferUsageService::class)->releaseItems($order, $lines);
                app(PromotionUsageService::class)->releaseItems($order, $lines);
            },
        );
        Event::listen(
            'ecommerce.order.completed',
            fn ($order) => app(CashbackRewardService::class)->sync($order),
        );
        Event::listen(
            'ecommerce.order.payment_status_changed',
            fn ($order) => app(CashbackRewardService::class)->sync($order),
        );
    }
}
