<?php

namespace Modules\OffersPromotions\Database\Seeders;

use App\Models\Customer;
use App\Models\CustomerAudience;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Modules\Ecommerce\Database\Seeders\EcommerceOfferDemoSeeder;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Services\OfferRuleWriter;

class OfferDemoSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(EcommerceOfferDemoSeeder::class);

        DB::transaction(function (): void {
            $productIds = DB::table('ecommerce_products')
                ->where('slug', 'like', 'offer-demo-product-%')
                ->orderBy('slug')
                ->pluck('id')
                ->map(fn ($id): int => (int) $id);
            $sellerIds = $this->seedSellers($productIds->all());

            $this->seedCustomers();
            $audiences = $this->seedAudiences();
            $collections = EcommerceCollection::query()
                ->whereIn('slug', ['demo-mega-sale-products', 'demo-brand-one-products'])
                ->pluck('id', 'slug');

            $mega = $this->offer('demo-mega-offer', [
                'name' => 'Demo Mega Offer',
                'benefit_type' => 'percentage_discount',
                'description' => 'A public offer with more than 100 selected products for pagination testing.',
                'discount_type' => 'percentage',
                'discount_value' => 12,
                'maximum_discount' => 1500,
                'priority' => 20,
                'allow_coupons' => true,
                'settings' => ['per_customer_limit' => 10],
                'product_scope' => 'products',
                'customer_scope' => 'everyone',
            ]);
            $this->targets($mega, $productIds->map(fn (int $id): array => $this->target('product', 'product', $id))->all());

            $flash = $this->offer('demo-flash-sale', [
                'name' => 'Demo Flash Sale',
                'benefit_type' => 'percentage_discount',
                'sale_mode' => 'flash',
                'description' => 'Collection-targeted flash sale with a countdown.',
                'discount_type' => 'percentage',
                'discount_value' => 18,
                'maximum_discount' => 2000,
                'priority' => 10,
                'allow_coupons' => false,
                'settings' => ['per_customer_limit' => 3],
                'product_scope' => 'collections',
                'customer_scope' => 'everyone',
                'ends_at' => now()->addDays(7),
            ]);
            $this->targets($flash, [
                $this->target('product', 'collection', (int) $collections['demo-mega-sale-products']),
            ]);

            $bundle = $this->offer('demo-bundle-offer', [
                'name' => 'Demo Bundle Offer',
                'benefit_type' => 'bundle_price',
                'description' => 'Choose three eligible products to receive the bundle discount.',
                'discount_type' => 'percentage',
                'discount_value' => 15,
                'priority' => 30,
                'allow_coupons' => false,
                'settings' => ['minimum_products' => 3, 'maximum_products' => 5, 'per_customer_limit' => 2],
                'product_scope' => 'collections',
                'customer_scope' => 'everyone',
            ]);
            $this->targets($bundle, [
                $this->target('product', 'collection', (int) $collections['demo-brand-one-products']),
            ]);

            $vip = $this->offer('demo-vip-offer', [
                'name' => 'Demo VIP Offer',
                'benefit_type' => 'flat_discount',
                'description' => 'Audience-restricted offer for active VIP demo customers.',
                'discount_type' => 'fixed',
                'discount_value' => 300,
                'minimum_purchase' => 1500,
                'priority' => 5,
                'allow_coupons' => false,
                'settings' => ['per_customer_limit' => 2],
                'product_scope' => 'products',
                'customer_scope' => 'audiences',
            ]);
            $this->targets($vip, [
                ...$productIds->take(24)->map(fn (int $id): array => $this->target('product', 'product', $id))->all(),
                $this->target('customer', 'audience', (int) $audiences['demo-vip-customers']),
            ]);

            $overlap = $this->offer('demo-best-price-wins', [
                'name' => 'Demo Best Price Wins',
                'benefit_type' => 'percentage_discount',
                'description' => 'Overlaps the Mega and Flash offers to verify that the lowest valid product price wins.',
                'discount_type' => 'percentage',
                'discount_value' => 25,
                'priority' => 50,
                'product_scope' => 'products',
                'customer_scope' => 'everyone',
            ]);
            $this->targets($overlap, $productIds->take(40)
                ->map(fn (int $id): array => $this->target('product', 'product', $id))->all());

            if ($sellerIds !== []) {
                $sellerProducts = DB::table('ecommerce_products')
                    ->whereIn('id', $productIds->take(90))
                    ->whereNotNull('seller_id')
                    ->orderBy('id')
                    ->get(['id', 'seller_id', 'regular_price', 'sale_price']);

                $marketplace = $this->offer('demo-seller-price-range', [
                    'name' => 'Demo Seller Price Range',
                    'benefit_type' => 'price_range',
                    'description' => 'Sellers choose a price from 299 to 499 and allocate promotional quantity.',
                    'pricing_mode' => 'price_range',
                    'minimum_offer_price' => 299,
                    'maximum_offer_price' => 499,
                    'participation_required' => true,
                    'seller_participation' => true,
                    'approval_required' => true,
                    'priority' => 8,
                    'product_scope' => 'products',
                    'customer_scope' => 'everyone',
                ]);
                $this->items($marketplace, $sellerProducts->take(30), function (object $product, int $index): array {
                    $currentPrice = min((float) $product->regular_price, (float) ($product->sale_price ?: $product->regular_price));

                    return [
                        'offer_price' => min(469, max(299, round($currentPrice - 25, 2))),
                        'offer_quantity' => 40 + $index,
                        'per_customer_limit' => 2,
                        'status' => ($index + 1) % 6 === 0 ? 'pending' : 'approved',
                    ];
                });

                $sellerBundle = $this->offer('demo-seller-bundle', [
                    'name' => 'Demo Multi Seller Bundle',
                    'benefit_type' => 'bundle_price',
                    'description' => 'Three approved seller products sold together for one bundle price.',
                    'pricing_mode' => 'automatic',
                    'participation_required' => true,
                    'seller_participation' => true,
                    'approval_required' => true,
                    'priority' => 12,
                    'product_scope' => 'products',
                    'customer_scope' => 'everyone',
                    'settings' => ['minimum_products' => 3, 'maximum_products' => 3, 'bundle_price' => 999],
                ]);
                $bundleProducts = $sellerProducts->groupBy('seller_id')->map->first()->take(3)->values();
                $this->items($sellerBundle, $bundleProducts, fn (): array => [
                    'offer_quantity' => 25,
                    'per_customer_limit' => 1,
                    'status' => 'approved',
                ]);

                $sellerBogo = $this->offer('demo-seller-bogo', [
                    'name' => 'Demo Seller Buy 1 Get 1',
                    'benefit_type' => 'buy_x_get_y',
                    'description' => 'Approved seller products participate in a same-product Buy 1 Get 1 deal.',
                    'pricing_mode' => 'automatic',
                    'participation_required' => true,
                    'seller_participation' => true,
                    'approval_required' => true,
                    'priority' => 15,
                    'product_scope' => 'products',
                    'customer_scope' => 'everyone',
                    'settings' => [
                        'buy_quantity' => 1,
                        'reward_quantity' => 1,
                        'reward_scope' => 'same_products',
                        'reward_product_ids' => [],
                        'reward_discount_type' => 'percentage',
                        'reward_discount_value' => 100,
                        'repeat_reward' => true,
                        'max_reward_quantity' => 2,
                    ],
                ]);
                $this->items($sellerBogo, $sellerProducts->skip(30)->take(18), fn (): array => [
                    'offer_quantity' => 60,
                    'per_customer_limit' => 4,
                    'status' => 'approved',
                ]);
            }
        });

        $this->command?->info('Seeded products, customers, audiences, overlapping offers and multi-seller participation demos.');
    }

    private function seedCustomers(): void
    {
        $now = now();
        $rows = collect(range(1, 120))->map(fn (int $number): array => [
            'customer_code' => sprintf('DEMO-CUS-%04d', $number),
            'customer_type' => $number % 10 === 0 ? 'company' : 'individual',
            'name' => sprintf('Offer Demo Customer %03d', $number),
            'email' => sprintf('offer.demo.%03d@example.test', $number),
            'phone' => sprintf('+8801700%06d', $number),
            'whatsapp_number' => $number % 3 === 0 ? null : sprintf('+8801700%06d', $number),
            'customer_group' => $number <= 40 ? 'vip' : 'retail',
            'source' => 'offer-demo-seeder',
            'status' => $number % 20 === 0 ? 'inactive' : 'active',
            'priority' => $number <= 40 ? 'high' : 'medium',
            'present_country' => 'Bangladesh',
            'present_city' => $number % 2 === 0 ? 'Dhaka' : 'Chattogram',
            'same_address' => true,
            'lifetime_value' => $number * 500,
            'tags' => json_encode($number <= 40 ? ['offer-demo', 'vip'] : ['offer-demo'], JSON_THROW_ON_ERROR),
            'created_at' => $now,
            'updated_at' => $now,
            'deleted_at' => null,
        ])->all();

        DB::table('customers')->upsert(
            $rows,
            ['customer_code'],
            collect(array_keys($rows[0]))
                ->reject(fn (string $column): bool => in_array($column, ['customer_code', 'created_at'], true))
                ->all(),
        );
    }

    /** @return array<string, int> */
    private function seedAudiences(): array
    {
        $vipIds = Customer::query()
            ->where('customer_code', 'like', 'DEMO-CUS-%')
            ->where('customer_group', 'vip')
            ->orderBy('id')
            ->limit(40)
            ->pluck('id');
        $static = CustomerAudience::withTrashed()->updateOrCreate(
            ['name' => 'Demo VIP Customers'],
            [
                'description' => 'Reusable static audience for exclusive Offer testing.',
                'type' => 'static',
                'filters' => [],
                'rules_version' => 1,
                'estimated_count' => $vipIds->count(),
                'is_active' => true,
                'deleted_at' => null,
            ],
        );
        $static->members()->sync($vipIds->all());

        $activeCount = Customer::query()->where('status', 'active')->count();
        $dynamic = CustomerAudience::withTrashed()->updateOrCreate(
            ['name' => 'All Active Customers'],
            [
                'description' => 'Dynamic audience evaluated from the current customer data.',
                'type' => 'dynamic',
                'filters' => ['status' => 'active'],
                'rules_version' => 1,
                'estimated_count' => $activeCount,
                'is_active' => true,
                'deleted_at' => null,
            ],
        );
        $dynamic->members()->detach();

        return [
            'demo-vip-customers' => (int) $static->id,
            'all-active-customers' => (int) $dynamic->id,
        ];
    }

    private function offer(string $slug, array $attributes): Offer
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
            'seller_participation_mode' => ($attributes['seller_participation'] ?? false) ? 'open' : 'admin_only',
            ...($attributes['settings'] ?? []),
        ];

        $offer = Offer::withTrashed()->updateOrCreate(
            ['slug' => $slug],
            [
                'status' => 'active',
                'benefit_type' => 'percentage_discount',
                'sale_mode' => 'standard',
                'pricing_mode' => 'automatic',
                'participation_required' => false,
                'minimum_purchase' => 0,
                'starts_at' => now()->subDay(),
                'ends_at' => now()->addDays(30),
                'seller_participation' => false,
                'approval_required' => false,
                'eligibility_rules' => [],
                'settings' => $settings,
                'deleted_at' => null,
                ...$attributes,
                'settings' => $settings,
            ],
        );

        app(OfferRuleWriter::class)->sync($offer);

        return $offer;
    }

    /** @param array<int, int> $productIds
     *  @return array<int, int>
     */
    private function seedSellers(array $productIds): array
    {
        if (! Schema::hasTable('sellers') || ! Schema::hasColumn('ecommerce_products', 'seller_id')) {
            return [];
        }

        $now = now();
        $emails = collect(range(1, 3))->map(fn (int $number): string => "offer.seller.{$number}@example.test");
        $users = $emails->map(fn (string $email, int $index): array => [
            'name' => 'Offer Demo Seller '.($index + 1),
            'username' => 'offer_demo_seller_'.($index + 1),
            'email' => $email,
            'password' => Hash::make('password'),
            'user_type' => 'vendor',
            'status' => 'active',
            'email_verified_at' => $now,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();
        DB::table('users')->upsert($users, ['email'], ['name', 'username', 'password', 'user_type', 'status', 'email_verified_at', 'updated_at']);
        $userIds = DB::table('users')->whereIn('email', $emails)->pluck('id', 'email');
        $sellers = $emails->values()->map(fn (string $email, int $index): array => [
            'user_id' => (int) $userIds[$email],
            'display_name' => 'Offer Demo Store '.($index + 1),
            'slug' => 'offer-demo-store-'.($index + 1),
            'contact_email' => $email,
            'status' => 'active',
            'created_at' => $now,
            'updated_at' => $now,
            'deleted_at' => null,
        ])->all();
        DB::table('sellers')->upsert($sellers, ['slug'], ['user_id', 'display_name', 'contact_email', 'status', 'updated_at', 'deleted_at']);
        $sellerIds = DB::table('sellers')->whereIn('slug', collect($sellers)->pluck('slug'))
            ->orderBy('id')->pluck('id')->map(fn ($id): int => (int) $id)->values();

        collect($productIds)->take(90)->chunk(30)->values()->each(
            fn ($ids, int $index) => DB::table('ecommerce_products')
                ->whereIn('id', $ids->all())
                ->update(['seller_id' => $sellerIds[$index], 'updated_at' => $now]),
        );

        return $sellerIds->all();
    }

    /** @param iterable<int, object> $products */
    private function items(Offer $offer, iterable $products, callable $attributes): void
    {
        DB::table('offer_items')->where('offer_id', $offer->id)->delete();
        $now = now();
        $rows = collect($products)->values()->map(function (object $product, int $index) use ($offer, $attributes, $now): array {
            $values = $attributes($product, $index);
            $approved = ($values['status'] ?? 'approved') === 'approved';

            return [
                'offer_id' => $offer->id,
                'product_id' => $product->id,
                'seller_id' => $product->seller_id,
                'variant_id' => null,
                'variant_key' => 0,
                'status' => $values['status'] ?? 'approved',
                'offer_price' => $values['offer_price'] ?? null,
                'discount_percentage' => $values['discount_percentage'] ?? null,
                'offer_quantity' => $values['offer_quantity'] ?? null,
                'per_customer_limit' => $values['per_customer_limit'] ?? null,
                'submitted_by' => null,
                'approved_by' => null,
                'approved_at' => $approved ? $now : null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        })->all();

        if ($rows !== []) {
            DB::table('offer_items')->insert($rows);
        }
    }

    /** @param array<int, array<string, mixed>> $targets */
    private function targets(Offer $offer, array $targets): void
    {
        $offer->targets()->delete();
        $offer->targets()->createMany($targets);
    }

    /** @return array<string, mixed> */
    private function target(string $scope, string $type, int $id): array
    {
        return [
            'scope' => $scope,
            'target_type' => $type,
            'target_id' => $id,
            'is_exclusion' => false,
        ];
    }
}
