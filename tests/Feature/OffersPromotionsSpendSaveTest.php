<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Modules\Ecommerce\Models\EcommerceCheckoutSession;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceCheckoutService;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Modules\OffersPromotions\Services\EcommercePromotionEngine;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'OffersPromotions')]
class OffersPromotionsSpendSaveTest extends TestCase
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

    public function test_spend_save_uses_only_eligible_offer_adjusted_line_totals(): void
    {
        $promotion = $this->promotion([
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'minimum_purchase' => 80,
            'maximum_discount' => 15,
            'product_scope' => 'products',
        ]);
        $promotion->targets()->create([
            'scope' => 'product',
            'target_type' => 'product',
            'target_id' => 101,
            'is_exclusion' => false,
        ]);

        $result = $this->engine()->calculate([
            $this->item(1, 101, 80),
            $this->item(2, 202, 100),
        ], null, 'USD');

        $this->assertNotNull($result);
        $this->assertSame($promotion->id, $result['id']);
        $this->assertEquals(15.0, $result['discount_total']);
        $this->assertEquals([1 => 15.0], $result['allocations']);
    }

    public function test_lowest_priority_number_wins_when_multiple_promotions_match(): void
    {
        $later = $this->promotion(['name' => 'Later', 'slug' => 'later', 'priority' => 50]);
        $winner = $this->promotion(['name' => 'Winner', 'slug' => 'winner', 'priority' => 10]);

        $result = $this->engine()->calculate([$this->item(1, 101, 100)], null, 'USD');

        $this->assertSame($winner->id, $result['id']);
        $this->assertNotSame($later->id, $result['id']);
    }

    public function test_future_and_draft_promotions_do_not_change_checkout_prices(): void
    {
        $this->promotion(['status' => 'draft']);
        $this->promotion(['name' => 'Future', 'slug' => 'future', 'starts_at' => now()->addHour()]);

        $this->assertNull($this->engine()->calculate([$this->item(1, 101, 100)], null, 'USD'));
    }

    public function test_checkout_summary_applies_and_snapshots_the_promotion(): void
    {
        $promotion = $this->promotion();
        $product = EcommerceProduct::query()->create([
            'title' => 'Promotion Product',
            'slug' => 'promotion-product',
            'short_description' => 'Checkout integration test product',
            'product_type' => 'digital',
            'regular_price' => 100,
            'sku' => 'PROMO-001',
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $token = str()->random(64);
        $session = EcommerceCheckoutSession::query()->create([
            'token_hash' => hash('sha256', $token),
            'source' => 'direct',
            'currency' => 'USD',
            'status' => 'active',
            'expires_at' => now()->addHour(),
        ]);
        $session->items()->create(['product_id' => $product->id, 'quantity' => 1]);

        $summary = app(EcommerceCheckoutService::class)->summary(
            $session,
            Request::create('/api/v1/checkout', 'GET'),
            $token,
        )['session'];

        $this->assertSame($promotion->id, data_get($summary, 'promotion.id'));
        $this->assertSame('10.00', $summary['discount_total']);
        $this->assertSame('90.00', $summary['grand_total']);
        $this->assertEquals(10.0, data_get($summary, 'items.0.promotion_discount'));
    }

    public function test_quantity_discount_counts_only_eligible_product_quantities(): void
    {
        $promotion = $this->promotion([
            'name' => 'Buy Three Save Ten Percent',
            'slug' => 'buy-three-save-ten-percent',
            'benefit_type' => 'quantity_discount',
            'discount_type' => 'percentage',
            'discount_value' => 10,
            'minimum_purchase' => 0,
            'product_scope' => 'products',
            'settings' => ['minimum_quantity' => 3],
        ]);
        $promotion->targets()->create([
            'scope' => 'product',
            'target_type' => 'product',
            'target_id' => 101,
            'is_exclusion' => false,
        ]);

        $result = $this->engine()->calculate([
            [...$this->item(1, 101, 150), 'quantity' => 3],
            [...$this->item(2, 202, 200), 'quantity' => 10],
        ], null, 'USD');

        $this->assertSame($promotion->id, $result['id']);
        $this->assertSame(3, $result['minimum_quantity']);
        $this->assertEquals(15.0, $result['discount_total']);
        $this->assertEquals([1 => 15.0], $result['allocations']);
    }

    public function test_quantity_discount_is_skipped_below_the_required_quantity(): void
    {
        $this->promotion([
            'benefit_type' => 'quantity_discount',
            'settings' => ['minimum_quantity' => 3],
            'minimum_purchase' => 0,
        ]);

        $result = $this->engine()->calculate([
            [...$this->item(1, 101, 100), 'quantity' => 2],
        ], null, 'USD');

        $this->assertNull($result);
    }

    private function promotion(array $attributes = []): Offer
    {
        return Offer::create(array_merge([
            'name' => 'Spend and Save',
            'slug' => 'spend-and-save-'.uniqid(),
            'benefit_type' => 'spend_save',
            'display_style' => 'standard',
            'status' => 'active',
            'discount_type' => 'fixed',
            'discount_value' => 10,
            'minimum_purchase' => 50,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'priority' => 100,
            'allow_coupons' => false,
            'product_scope' => 'all',
            'customer_scope' => 'everyone',
        ], $attributes));
    }

    private function item(int $id, int $productId, float $total): array
    {
        return [
            'id' => $id,
            'product_id' => $productId,
            'category_ids' => [],
            'quantity' => 1,
            'line_total' => $total,
            'offer_id' => null,
        ];
    }

    private function engine(): EcommercePromotionEngine
    {
        return $this->app->make(EcommercePromotionEngine::class);
    }
}
