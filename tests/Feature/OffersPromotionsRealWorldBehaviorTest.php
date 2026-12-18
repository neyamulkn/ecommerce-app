<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommercePriceResolver;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Modules\OffersPromotions\Services\EcommercePromotionEngine;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'OffersPromotions')]
class OffersPromotionsRealWorldBehaviorTest extends TestCase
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

    public function test_only_the_active_flash_offer_is_used_and_it_exposes_countdown_details(): void
    {
        $product = $this->product('Flash product');
        $this->offer([
            'name' => 'Expired flash sale',
            'slug' => 'expired-flash-sale',
            'sale_mode' => 'flash',
            'discount_value' => 50,
            'ends_at' => now()->subMinute(),
            'priority' => 1,
            'settings' => ['show_countdown' => true],
        ]);
        $active = $this->offer([
            'name' => 'Active flash sale',
            'slug' => 'active-flash-sale',
            'sale_mode' => 'flash',
            'discount_value' => 20,
            'priority' => 10,
            'settings' => ['show_countdown' => true],
        ]);

        $quote = app(EcommercePriceResolver::class)->quote(
            $product,
            Request::create('/api/v1/ecommerce/products/'.$product->slug, 'GET'),
        );

        $this->assertSame('80.00', $quote['unit_price']);
        $this->assertSame($active->id, $quote['offer_id']);
        $this->assertSame('flash', data_get($quote, 'offer.sale_mode'));
        $this->assertTrue(data_get($quote, 'offer.countdown'));
    }

    public function test_sold_out_clearance_quantity_does_not_change_the_product_price(): void
    {
        $product = $this->product('Clearance product');
        $offer = $this->offer([
            'name' => 'Stock limited clearance',
            'slug' => 'stock-limited-clearance',
            'sale_mode' => 'clearance',
            'discount_value' => 30,
            'settings' => [
                'offer_quantity' => 1,
                'clearance_run_until' => 'stock',
            ],
        ]);
        DB::table('offer_usages')->insert([
            'offer_id' => $offer->id,
            'source_type' => 'order',
            'source_id' => 999,
            'quantity' => 1,
            'discount_amount' => 30,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $quote = app(EcommercePriceResolver::class)->quote(
            $product,
            Request::create('/api/v1/ecommerce/products/'.$product->slug, 'GET'),
        );

        $this->assertSame('100.00', $quote['unit_price']);
        $this->assertSame('standard', $quote['pricing_source']);
        $this->assertNull($quote['offer_id']);
    }

    public function test_buy_one_get_one_free_requires_two_units_and_discounts_one_unit(): void
    {
        $product = $this->product('BOGO product');
        $offer = $this->offer([
            'name' => 'Buy one get one free',
            'slug' => 'buy-one-get-one-free',
            'benefit_type' => 'buy_x_get_y',
            'settings' => [
                'buy_quantity' => 1,
                'reward_quantity' => 1,
                'reward_scope' => 'same_products',
                'reward_product_ids' => [],
                'reward_discount_type' => 'percentage',
                'reward_discount_value' => 100,
                'repeat_reward' => true,
            ],
        ]);
        $engine = app(EcommercePromotionEngine::class);

        $result = $engine->calculate([[
            'id' => 'bogo-line',
            'product_id' => $product->id,
            'category_ids' => [],
            'quantity' => 2,
            'line_total' => 200,
        ]], null, 'USD');

        $this->assertSame($offer->id, $result['id']);
        $this->assertEquals(100.0, $result['discount_total']);
        $this->assertEquals(100.0, $result['allocations']['bogo-line']);
        $this->assertSame(1, $result['reward_quantity']);
        $this->assertNull($engine->calculate([[
            'id' => 'incomplete-bogo-line',
            'product_id' => $product->id,
            'category_ids' => [],
            'quantity' => 1,
            'line_total' => 100,
        ]], null, 'USD'));
    }

    public function test_fixed_bundle_price_applies_only_when_the_complete_bundle_is_in_the_cart(): void
    {
        $first = $this->product('First bundle product');
        $second = $this->product('Second bundle product');
        $offer = $this->offer([
            'name' => 'Two products for 150',
            'slug' => 'two-products-for-150',
            'benefit_type' => 'bundle_price',
            'discount_value' => 0,
            'settings' => [
                'minimum_products' => 2,
                'maximum_products' => 2,
                'bundle_price' => 150,
            ],
        ]);
        $request = Request::create('/api/v1/ecommerce/cart', 'GET');
        $resolver = app(EcommercePriceResolver::class);
        $lines = collect([
            $this->line(1, $first),
            $this->line(2, $second),
        ]);

        $quotes = $resolver->quoteMany($lines, $request);

        $this->assertSame($offer->id, $quotes->get('1')['offer_id']);
        $this->assertSame($offer->id, $quotes->get('2')['offer_id']);
        $this->assertSame(150.0, $quotes->sum(fn (array $quote): float => (float) $quote['unit_price']));

        $incomplete = $resolver->quoteMany(collect([$this->line(3, $first)]), $request)->get('3');
        $this->assertSame('100.00', $incomplete['unit_price']);
        $this->assertSame('standard', $incomplete['pricing_source']);
    }

    private function offer(array $attributes = []): Offer
    {
        return Offer::query()->create(array_replace([
            'name' => 'Real world offer '.uniqid(),
            'slug' => 'real-world-offer-'.uniqid(),
            'benefit_type' => 'percentage_discount',
            'sale_mode' => 'standard',
            'status' => 'active',
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'pricing_mode' => 'automatic',
            'participation_required' => false,
            'minimum_purchase' => 0,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'priority' => 10,
            'allow_coupons' => false,
            'product_scope' => 'all',
            'customer_scope' => 'everyone',
        ], $attributes));
    }

    private function product(string $title): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'title' => $title,
            'slug' => str($title)->slug().'-'.uniqid(),
            'short_description' => 'Real-world offer behavior test product.',
            'product_type' => 'physical',
            'regular_price' => 100,
            'sku' => 'REAL-OFFER-'.uniqid(),
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ])->load('categories');
    }

    private function line(int $id, EcommerceProduct $product): object
    {
        return (object) [
            'id' => $id,
            'product_id' => $product->id,
            'variant_id' => null,
            'product' => $product,
            'variant' => null,
            'quantity' => 1,
        ];
    }
}
