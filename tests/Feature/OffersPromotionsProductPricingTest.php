<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Http\Resources\StorefrontProductResource;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommercePriceResolver;
use Modules\Ecommerce\Services\EcommerceStorefrontService;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Modules\OffersPromotions\Services\EcommerceOfferEngine;
use Modules\OffersPromotions\Services\OfferStorefrontService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'OffersPromotions')]
class OffersPromotionsProductPricingTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
        $this->artisan('migrate', [
            '--path' => 'Modules/OffersPromotions/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(OffersPromotionsServiceProvider::class);
    }

    public function test_storefront_pricing_uses_the_best_offer_for_each_product_in_the_collection(): void
    {
        $tenPercent = $this->offer('Ten percent', 10, 10);
        $twentyFivePercent = $this->offer('Twenty five percent', 25, 100);
        $products = collect([
            $this->product('First product', 'PRICE-001', 100),
            $this->product('Second product', 'PRICE-002', 200),
        ]);

        app(EcommerceStorefrontService::class)->prepareProductCards(
            $products,
            Request::create('/api/v1/ecommerce/products', 'GET'),
        );

        $resources = $products
            ->map(fn (EcommerceProduct $product): array => (new StorefrontProductResource($product))
                ->resolve(Request::create('/api/v1/ecommerce/products', 'GET')));

        $this->assertSame(['75.00', '150.00'], $resources->pluck('pricing.unit_price')->all());
        $this->assertSame(['100.00', '200.00'], $resources->pluck('pricing.compare_at_price')->all());
        $this->assertSame(['offer', 'offer'], $resources->pluck('pricing.source')->all());
        $this->assertSame(
            [$twentyFivePercent->id, $twentyFivePercent->id],
            $resources->pluck('offer.id')->all(),
        );
        $this->assertNotSame($tenPercent->id, $resources->first()['offer']['id']);
    }

    public function test_offer_is_calculated_from_the_current_sale_price(): void
    {
        $this->offer('Sale price offer', 25, 10);
        $product = $this->product('Sale product', 'PRICE-SALE', 100, 80);

        app(EcommerceStorefrontService::class)->prepareProductCards(
            collect([$product]),
            Request::create('/api/v1/ecommerce/products', 'GET'),
        );
        $resource = (new StorefrontProductResource($product))
            ->resolve(Request::create('/api/v1/ecommerce/products', 'GET'));

        $this->assertSame('60.00', data_get($resource, 'pricing.unit_price'));
        $this->assertSame('80.00', data_get($resource, 'pricing.compare_at_price'));
        $this->assertSame('20.00', data_get($resource, 'pricing.unit_discount'));
        $this->assertSame('offer', data_get($resource, 'pricing.source'));
    }

    public function test_maximum_discount_is_applied_independently_to_each_product_card(): void
    {
        $offer = $this->offer('Capped discount', 50, 10);
        $offer->update(['maximum_discount' => 10]);
        $products = collect([
            $this->product('First capped product', 'PRICE-CAP-001', 100),
            $this->product('Second capped product', 'PRICE-CAP-002', 100),
        ]);

        app(EcommerceStorefrontService::class)->prepareProductCards(
            $products,
            Request::create('/api/v1/ecommerce/products', 'GET'),
        );

        $this->assertSame(
            ['90.00', '90.00'],
            $products->map(fn (EcommerceProduct $product): string => data_get(
                (new StorefrontProductResource($product))
                    ->resolve(Request::create('/api/v1/ecommerce/products', 'GET')),
                'pricing.unit_price',
            ))->all(),
        );
    }

    public function test_product_details_resolves_offer_price_and_quantity_per_variant(): void
    {
        $offer = $this->offer('Selected variant offer', 20, 10);
        $offer->update(['participation_required' => true]);
        $product = $this->product('Variant offer product', 'VARIANT-OFFER', 100);
        $included = $product->variants()->create([
            'combination' => ['color' => 'black'],
            'sku' => 'VARIANT-OFFER-BLACK',
            'regular_price' => 100,
            'stock' => 20,
            'is_active' => true,
        ]);
        $excluded = $product->variants()->create([
            'combination' => ['color' => 'white'],
            'sku' => 'VARIANT-OFFER-WHITE',
            'regular_price' => 120,
            'stock' => 20,
            'is_active' => true,
        ]);
        $offer->items()->create([
            'product_id' => $product->id,
            'variant_id' => $included->id,
            'variant_key' => $included->id,
            'status' => 'approved',
            'offer_quantity' => 5,
        ]);
        $product->load(['categories', 'variants']);
        $request = Request::create('/api/v1/ecommerce/products/'.$product->slug, 'GET');

        app(EcommerceStorefrontService::class)->attachPricingExtensions(
            collect([$product]),
            $request,
            true,
        );
        $resource = (new StorefrontProductResource($product))->resolve($request);

        $this->assertSame('80.00', data_get($resource, "variant_pricing.variant_{$included->id}.unit_price"));
        $this->assertSame('offer', data_get($resource, "variant_pricing.variant_{$included->id}.source"));
        $this->assertSame(5, data_get($resource, "offer_variants.variant_{$included->id}.remaining_quantity"));
        $this->assertSame('120.00', data_get($resource, "variant_pricing.variant_{$excluded->id}.unit_price"));
        $this->assertSame('standard', data_get($resource, "variant_pricing.variant_{$excluded->id}.source"));
        $this->assertNull(data_get($resource, "offer_variants.variant_{$excluded->id}"));

        $resolver = app(EcommercePriceResolver::class);
        $this->assertSame('80.00', $resolver->quote($product, $request, 1, $included)['unit_price']);
        $this->assertSame('120.00', $resolver->quote($product, $request, 1, $excluded)['unit_price']);
    }

    public function test_product_card_offer_queries_remain_bounded_for_a_large_page(): void
    {
        $this->offer('Page offer', 10, 10);
        $products = collect(range(1, 30))->map(fn (int $index): EcommerceProduct => $this->product(
            "Page product {$index}",
            "PAGE-{$index}",
            100 + $index,
        ));

        $this->app->forgetInstance(EcommerceOfferEngine::class);
        DB::flushQueryLog();
        DB::enableQueryLog();

        app(EcommerceStorefrontService::class)->prepareProductCards(
            $products,
            Request::create('/api/v1/ecommerce/products', 'GET'),
        );

        $queryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(10, $queryCount);
        $this->assertSame(30, $products->filter(
            fn (EcommerceProduct $product): bool => data_get(
                $product->storefront_extensions,
                'pricing.source',
            ) === 'offer',
        )->count());
    }

    public function test_guest_product_card_shows_an_offer_that_requires_an_account_at_checkout(): void
    {
        $offer = $this->offer('Customer limited offer', 20, 10);
        $offer->update(['settings' => ['per_customer_limit' => 2]]);
        $product = $this->product('Guest visible offer', 'GUEST-OFFER', 100);

        app(EcommerceStorefrontService::class)->prepareProductCards(
            collect([$product]),
            Request::create('/api/v1/ecommerce/products', 'GET'),
        );
        $resource = (new StorefrontProductResource($product))
            ->resolve(Request::create('/api/v1/ecommerce/products', 'GET'));

        $this->assertSame('80.00', data_get($resource, 'pricing.unit_price'));
        $this->assertSame('offer', data_get($resource, 'pricing.source'));
        $this->assertSame($offer->id, data_get($resource, 'offer.id'));
        $this->assertTrue(data_get($resource, 'offer.display.show_offer_badge'));
        $this->assertTrue(data_get($resource, 'offer.display.show_on_product_card'));
    }

    public function test_offer_list_uses_visible_display_defaults_but_respects_an_explicit_opt_out(): void
    {
        $offer = $this->offer('Storefront visible offer', 10, 10);
        $storefront = app(OfferStorefrontService::class);

        $this->assertContains($offer->id, $storefront->paginate([])->getCollection()->modelKeys());

        $offer->update(['settings' => ['show_on_offers_page' => false]]);

        $this->assertNotContains($offer->id, $storefront->paginate([])->getCollection()->modelKeys());
    }

    private function offer(string $name, float $discount, int $priority): Offer
    {
        return Offer::query()->create([
            'name' => $name,
            'slug' => str($name)->slug().'-'.uniqid(),
            'benefit_type' => 'percentage_discount',
            'sale_mode' => 'standard',
            'status' => 'active',
            'discount_type' => 'percentage',
            'discount_value' => $discount,
            'pricing_mode' => 'automatic',
            'participation_required' => false,
            'minimum_purchase' => 0,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'priority' => $priority,
            'allow_coupons' => false,
            'product_scope' => 'all',
            'customer_scope' => 'everyone',
        ]);
    }

    private function product(
        string $title,
        string $sku,
        float $regularPrice,
        ?float $salePrice = null,
    ): EcommerceProduct {
        $product = EcommerceProduct::query()->create([
            'title' => $title,
            'slug' => str($title)->slug().'-'.uniqid(),
            'short_description' => 'Offer pricing test product.',
            'product_type' => 'physical',
            'regular_price' => $regularPrice,
            'sale_price' => $salePrice,
            'sku' => $sku,
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ]);

        return $product->load('categories');
    }
}
