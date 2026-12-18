<?php

namespace Tests\Feature;

use App\Models\Customer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Modules\OffersPromotions\Services\OfferUsageService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'OffersPromotions')]
class OffersPromotionsOfferUsageTest extends TestCase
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

    public function test_offer_quantity_is_consumed_atomically_and_repeated_consumption_is_idempotent(): void
    {
        $offer = $this->offer(['offer_quantity' => 2]);
        $order = $this->orderWithOffer($offer, 2);
        $usage = app(OfferUsageService::class);

        $usage->consume($order);
        $usage->consume($order);

        $this->assertDatabaseCount('offer_usages', 1);
        $this->assertDatabaseHas('offer_usages', [
            'offer_id' => $offer->id,
            'source_id' => $order->id,
            'quantity' => 2,
            'released_at' => null,
        ]);

        try {
            $usage->consume($this->orderWithOffer($offer, 1));
            $this->fail('The sold-out offer should reject another order.');
        } catch (ValidationException $exception) {
            $this->assertSame(
                "The promotional quantity for {$offer->name} has sold out. Your checkout prices have been refreshed.",
                $exception->errors()['items'][0],
            );
        }
    }

    public function test_customer_limit_only_counts_active_usage(): void
    {
        $customer = Customer::query()->create([
            'customer_code' => 'OFFER-CUSTOMER',
            'name' => 'Offer Customer',
            'email' => 'offer-customer@example.test',
            'status' => 'active',
        ]);
        $offer = $this->offer(['per_customer_limit' => 2]);
        $usage = app(OfferUsageService::class);
        $firstOrder = $this->orderWithOffer($offer, 2, null, $customer);

        $usage->consume($firstOrder);

        try {
            $usage->consume($this->orderWithOffer($offer, 1, null, $customer));
            $this->fail('The active per-customer offer limit should be enforced.');
        } catch (ValidationException) {
            $this->assertDatabaseCount('offer_usages', 1);
        }

        $usage->release($firstOrder);
        $replacement = $this->orderWithOffer($offer, 1, null, $customer);
        $usage->consume($replacement);

        $this->assertDatabaseHas('offer_usages', [
            'offer_id' => $offer->id,
            'source_id' => $replacement->id,
            'quantity' => 1,
            'released_at' => null,
        ]);
    }

    public function test_participating_product_quantity_is_released_for_a_later_order(): void
    {
        $offer = $this->offer([], true);
        $product = $this->product();
        $offerItem = OfferItem::query()->create([
            'offer_id' => $offer->id,
            'product_id' => $product->id,
            'variant_key' => 0,
            'status' => 'approved',
            'offer_price' => 80,
            'offer_quantity' => 2,
        ]);
        $usage = app(OfferUsageService::class);
        $firstOrder = $this->orderWithOffer($offer, 2, $offerItem);

        $usage->consume($firstOrder);

        $blockedOrder = $this->orderWithOffer($offer, 1, $offerItem);
        try {
            $usage->consume($blockedOrder);
            $this->fail('The participating product quantity should be enforced.');
        } catch (ValidationException) {
            $this->assertDatabaseMissing('offer_item_usages', ['order_item_id' => $blockedOrder->items()->value('id')]);
        }

        $usage->release($firstOrder);
        $usage->consume($blockedOrder);

        $this->assertDatabaseHas('offer_item_usages', [
            'offer_item_id' => $offerItem->id,
            'order_item_id' => $blockedOrder->items()->value('id'),
            'quantity' => 1,
            'released_at' => null,
        ]);
    }

    private function offer(array $settings = [], bool $participationRequired = false): Offer
    {
        return Offer::query()->create([
            'name' => 'Atomic offer '.uniqid(),
            'slug' => 'atomic-offer-'.uniqid(),
            'benefit_type' => 'percentage_discount',
            'sale_mode' => 'standard',
            'status' => 'active',
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'pricing_mode' => $participationRequired ? 'price_range' : 'automatic',
            'participation_required' => $participationRequired,
            'minimum_purchase' => 0,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'priority' => 10,
            'allow_coupons' => false,
            'product_scope' => 'all',
            'customer_scope' => 'everyone',
            'settings' => $settings,
        ]);
    }

    private function product(): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'title' => 'Offer usage product',
            'slug' => 'offer-usage-product-'.uniqid(),
            'short_description' => 'Offer usage test product.',
            'product_type' => 'physical',
            'regular_price' => 100,
            'sku' => 'USAGE-'.uniqid(),
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ]);
    }

    private function orderWithOffer(
        Offer $offer,
        int $quantity,
        ?OfferItem $offerItem = null,
        ?Customer $customer = null,
    ): EcommerceOrder {
        $product = $offerItem?->product ?: $this->product();
        $unitPrice = $offerItem?->offer_price !== null ? (float) $offerItem->offer_price : 80.0;
        $order = EcommerceOrder::query()->create([
            'order_number' => 'OFFER-'.uniqid(),
            'sales_channel' => 'storefront',
            'customer_id' => $customer?->id,
            'customer_name' => $customer?->name ?: 'Guest Customer',
            'currency' => 'USD',
            'subtotal' => $unitPrice * $quantity,
            'discount_total' => 20 * $quantity,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => $unitPrice * $quantity,
            'order_status' => 'pending',
            'payment_status' => 'unpaid',
            'placed_at' => now(),
        ]);
        $order->items()->create([
            'product_id' => $product->id,
            'product_name' => $product->title,
            'sku' => $product->sku,
            'quantity' => $quantity,
            'regular_unit_price' => 100,
            'unit_price' => $unitPrice,
            'line_total' => $unitPrice * $quantity,
            'discount_total' => 20 * $quantity,
            'pricing_source' => 'offer',
            'pricing_rule_id' => $offer->id,
            'pricing_snapshot' => [
                'offer_discount' => number_format(20 * $quantity, 2, '.', ''),
                'offer' => [
                    'id' => $offer->id,
                    'item_id' => $offerItem?->id,
                ],
            ],
        ]);

        return $order;
    }
}
