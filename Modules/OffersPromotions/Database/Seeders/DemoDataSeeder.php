<?php

namespace Modules\OffersPromotions\Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Services\OfferRuleWriter;

/**
 * A few realistic storefront offers on the demo catalog: a flash sale with a countdown, a category sale and a
 * clearance outlet. (OfferDemoSeeder is the larger QA data set with generated products; this one is for demos.)
 */
class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $this->offer('weekend-flash-sale', [
                'name' => 'Weekend Flash Sale: Audio & Wearables',
                'description' => '<p>Extra 15% off headphones, earbuds, speakers and smart watches. Ends soon!</p>',
                'sale_mode' => 'flash',
                'discount_value' => 15,
                'maximum_discount' => 100,
                'priority' => 10,
                'ends_at' => now()->addDays(3)->endOfDay(),
                'product_scope' => 'categories',
                'settings' => ['feature_on_homepage' => true, 'badge_text' => 'Flash -15%'],
            ], categories: ['ecommerce-audio', 'ecommerce-smart-watches']);

            $this->offer('home-kitchen-savings', [
                'name' => 'Home & Kitchen Savings',
                'description' => '<p>10% off coffee makers, air fryers, tableware and lighting for your home.</p>',
                'discount_value' => 10,
                'maximum_discount' => 50,
                'priority' => 30,
                'product_scope' => 'categories',
                'settings' => ['badge_text' => 'Home -10%'],
            ], categories: ['ecommerce-home-kitchen']);

            $this->offer('clearance-outlet', [
                'name' => 'Clearance Outlet',
                'description' => '<p>Last pieces at outlet prices: an extra 25% off while stock lasts.</p>',
                'sale_mode' => 'clearance',
                'discount_value' => 25,
                'maximum_discount' => 150,
                'priority' => 20,
                'product_scope' => 'products',
                'settings' => ['badge_text' => 'Clearance'],
            ], products: [
                'polarized-aviator-sunglasses', 'classic-leather-wallet', 'phantom-rgb-gaming-mouse',
                'turbo-4wd-rc-racing-car', 'digital-body-weight-scale', 'traillite-2-person-camping-tent',
            ]);
        });
    }

    /** @param list<string> $categories @param list<string> $products */
    private function offer(string $slug, array $attributes, array $categories = [], array $products = []): void
    {
        $saleMode = $attributes['sale_mode'] ?? 'standard';
        $settings = [
            'show_countdown' => $saleMode === 'flash',
            'show_offer_badge' => true,
            'badge_text' => '',
            'show_on_product_card' => true,
            'show_on_product_details' => true,
            'feature_on_homepage' => false,
            'show_on_offers_page' => true,
            'show_in_flash_section' => $saleMode === 'flash',
            'show_clearance_badge' => $saleMode === 'clearance',
            'seller_participation_mode' => 'admin_only',
            ...($attributes['settings'] ?? []),
        ];
        unset($attributes['settings']);

        $offer = Offer::withTrashed()->updateOrCreate(['slug' => $slug], [
            'status' => 'active',
            'benefit_type' => 'percentage_discount',
            'sale_mode' => 'standard',
            'pricing_mode' => 'automatic',
            'discount_type' => 'percentage',
            'participation_required' => false,
            'minimum_purchase' => 0,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDays(30),
            'seller_participation' => false,
            'approval_required' => false,
            'allow_coupons' => true,
            'customer_scope' => 'everyone',
            'eligibility_rules' => [],
            'deleted_at' => null,
            ...$attributes,
            'settings' => $settings,
        ]);

        $ids = $categories
            ? Category::query()->where('module_key', 'ecommerce')->whereIn('slug', $categories)->pluck('id')
            : EcommerceProduct::query()->whereIn('slug', $products)->pluck('id');

        $offer->targets()->delete();
        $offer->targets()->createMany($ids->map(fn (int $id): array => [
            'scope' => 'product',
            'target_type' => $categories ? 'category' : 'product',
            'target_id' => $id,
            'is_exclusion' => false,
        ])->all());

        app(OfferRuleWriter::class)->sync($offer);
    }
}
