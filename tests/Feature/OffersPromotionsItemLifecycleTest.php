<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommercePriceResolver;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Providers\MultiVendorServiceProvider;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;
use Modules\OffersPromotions\Providers\OffersPromotionsServiceProvider;
use Modules\OffersPromotions\Services\OfferItemService;
use Modules\OffersPromotions\Services\OfferService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce', 'MultiVendor', 'OffersPromotions')]
class OffersPromotionsItemLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
        $this->artisan('migrate', [
            '--path' => 'Modules/MultiVendor/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
        $this->artisan('migrate', [
            '--path' => 'Modules/OffersPromotions/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(MultiVendorServiceProvider::class);
        $this->app->register(OffersPromotionsServiceProvider::class);
    }

    public function test_seller_can_resubmit_a_rejected_product_and_approved_price_reaches_storefront(): void
    {
        $user = User::factory()->create();
        $seller = Seller::query()->create([
            'user_id' => $user->id,
            'display_name' => 'Lifecycle Seller',
            'slug' => 'lifecycle-seller',
            'contact_email' => 'lifecycle-seller@example.test',
            'status' => 'active',
        ]);
        $customerUser = User::factory()->create();
        $customer = Customer::query()->create([
            'customer_code' => 'LIFECYCLE-CUSTOMER',
            'customer_type' => 'individual',
            'name' => 'Lifecycle Customer',
            'email' => 'lifecycle-customer@example.test',
            'portal_user_id' => $customerUser->id,
            'portal_enabled' => true,
            'status' => 'active',
        ]);
        $product = $this->product('Seller offer product', ['seller_id' => $seller->id]);
        $offer = $this->offer([
            'benefit_type' => 'price_range',
            'pricing_mode' => 'price_range',
            'minimum_offer_price' => 70,
            'maximum_offer_price' => 90,
            'seller_participation' => true,
            'approval_required' => true,
            'settings' => ['seller_participation_mode' => 'open'],
        ]);
        $service = app(OfferItemService::class);

        $item = $service->save($offer, [
            'product_id' => $product->id,
            'offer_price' => 80,
            'offer_quantity' => 10,
            'per_customer_limit' => 2,
        ], $user->id, $seller->id);
        $this->assertSame('pending', $item->status);

        $item = $service->review($offer, $item, 'rejected', null, 'Increase the discount.');
        $this->assertSame('rejected', $item->status);
        $this->assertSame('Increase the discount.', $item->rejection_reason);

        $item = $service->save($offer, [
            'product_id' => $product->id,
            'offer_price' => 75,
            'offer_quantity' => 10,
            'per_customer_limit' => 2,
        ], $user->id, $seller->id);
        $this->assertSame('pending', $item->status);
        $this->assertNull($item->rejection_reason);

        $item = $service->review($offer, $item, 'approved');
        $this->assertSame('approved', $item->status);
        $this->assertSame('75.00', $item->offer_price);
        $this->assertSame('active', $offer->refresh()->status);

        $product->load('categories');
        $request = Request::create('/api/v1/ecommerce/products/'.$product->slug, 'GET');
        $request->setUserResolver(fn () => $customerUser);
        $quote = app(EcommercePriceResolver::class)->quote(
            $product,
            $request,
        );
        $this->assertSame('75.00', $quote['unit_price']);
        $this->assertSame('offer', $quote['pricing_source']);
        $this->assertSame($offer->id, $quote['offer_id']);

        $checkoutQuotes = app(EcommercePriceResolver::class)->quoteMany(collect([(object) [
            'id' => 1,
            'product_id' => $product->id,
            'variant_id' => null,
            'product' => $product,
            'variant' => null,
            'quantity' => 2,
        ]]), $request, $customer);
        $checkoutQuote = $checkoutQuotes->get('1');

        $this->assertSame('75.00', $checkoutQuote['unit_price']);
        $this->assertSame('offer', $checkoutQuote['pricing_source']);
        $this->assertSame($offer->id, $checkoutQuote['offer_id']);
        $this->assertSame($item->id, data_get($checkoutQuote, 'offer.item_id'));
        $this->assertSame(2, data_get($checkoutQuote, 'offer.customer_remaining_quantity'));
    }

    public function test_bulk_actions_change_only_items_in_the_expected_source_status(): void
    {
        $offer = $this->offer();
        $pending = $this->item($offer, 'pending', 'Pending product');
        $approved = $this->item($offer, 'approved', 'Approved product');
        $paused = $this->item($offer, 'paused', 'Paused product');
        $service = app(OfferItemService::class);
        $ids = [$pending->id, $approved->id, $paused->id];

        $result = $service->updateManyStatus($offer, $ids, 'approve');
        $this->assertSame(['selected' => 3, 'updated' => 1, 'skipped' => 2], $result);
        $this->assertSame('approved', $pending->refresh()->status);

        $result = $service->updateManyStatus($offer, $ids, 'pause');
        $this->assertSame(['selected' => 3, 'updated' => 2, 'skipped' => 1], $result);
        $this->assertSame('paused', $pending->refresh()->status);
        $this->assertSame('paused', $approved->refresh()->status);
        $this->assertSame('paused', $paused->refresh()->status);

        $result = $service->updateManyStatus($offer->refresh(), $ids, 'resume');
        $this->assertSame(['selected' => 3, 'updated' => 3, 'skipped' => 0], $result);
        $this->assertSame(3, OfferItem::query()->whereIn('id', $ids)->where('status', 'approved')->count());

        $pending->update(['status' => 'pending']);
        $result = $service->updateManyStatus($offer->refresh(), $ids, 'reject', null, 'Price is outside the offer rules.');
        $this->assertSame(['selected' => 3, 'updated' => 1, 'skipped' => 2], $result);
        $this->assertDatabaseHas('offer_items', [
            'id' => $pending->id,
            'status' => 'rejected',
            'rejection_reason' => 'Price is outside the offer rules.',
        ]);
    }

    public function test_bulk_action_rejects_items_from_another_offer(): void
    {
        $offer = $this->offer();
        $otherItem = $this->item($this->offer(), 'pending', 'Other offer product');

        $this->expectException(ValidationException::class);
        app(OfferItemService::class)->updateManyStatus($offer, [$otherItem->id], 'approve');
    }

    public function test_seller_join_campaign_can_open_for_submissions_before_products_are_approved(): void
    {
        $campaign = $this->offer([
            'status' => 'draft',
            'seller_participation' => true,
        ]);

        $updated = app(OfferService::class)->updateStatus($campaign, 'active');

        $this->assertSame('active', $updated->status);
        $this->assertFalse($updated->items()->where('status', 'approved')->exists());
    }

    public function test_admin_only_manual_offer_still_requires_an_approved_product_before_activation(): void
    {
        $offer = $this->offer(['status' => 'draft']);

        $this->expectException(ValidationException::class);
        app(OfferService::class)->updateStatus($offer, 'active');
    }

    private function offer(array $attributes = []): Offer
    {
        return Offer::query()->create(array_replace([
            'name' => 'Participation offer '.uniqid(),
            'slug' => 'participation-offer-'.uniqid(),
            'benefit_type' => 'percentage_discount',
            'sale_mode' => 'standard',
            'status' => 'active',
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'pricing_mode' => 'automatic',
            'participation_required' => true,
            'minimum_purchase' => 0,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'priority' => 10,
            'allow_coupons' => false,
            'product_scope' => 'all',
            'customer_scope' => 'everyone',
        ], $attributes));
    }

    private function item(Offer $offer, string $status, string $title): OfferItem
    {
        $product = $this->product($title);

        return OfferItem::query()->create([
            'offer_id' => $offer->id,
            'product_id' => $product->id,
            'variant_key' => 0,
            'status' => $status,
            'approved_at' => $status === 'approved' ? now() : null,
        ]);
    }

    private function product(string $title, array $attributes = []): EcommerceProduct
    {
        return EcommerceProduct::query()->create(array_replace([
            'title' => $title,
            'slug' => str($title)->slug().'-'.uniqid(),
            'short_description' => 'Offer participation lifecycle product.',
            'product_type' => 'physical',
            'regular_price' => 100,
            'sku' => 'OFFER-ITEM-'.uniqid(),
            'manage_stock' => false,
            'shipping_type' => 'free',
            'status' => 'published',
            'visibility' => 'public',
        ], $attributes));
    }
}
