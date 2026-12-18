<?php

namespace Modules\MultiVendor\Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\MultiVendor\Models\Seller;

/**
 * Three demo shops that sell the demo catalog, so seller pages, seller orders and payouts have data.
 *
 * Local only: the shop owners can sign in to the seller portal with DEMO_ADMIN_PASSWORD from .env.
 * Elsewhere they get a random password nobody knows.
 */
class DemoDataSeeder extends Seeder
{
    private const SHOPS = [
        ['slug' => 'techhub-store', 'name' => 'TechHub Store', 'email' => 'techhub.seller@example.test',
            'categories' => ['ecommerce-electronics', 'ecommerce-computers-gaming']],
        ['slug' => 'urban-style-co', 'name' => 'Urban Style Co.', 'email' => 'urbanstyle.seller@example.test',
            'categories' => ['ecommerce-fashion', 'ecommerce-beauty-health', 'ecommerce-sports-outdoor', 'ecommerce-digital-products']],
        ['slug' => 'home-essentials', 'name' => 'Home Essentials', 'email' => 'home.seller@example.test',
            'categories' => ['ecommerce-home-kitchen', 'ecommerce-tools-hardware', 'ecommerce-toys-hobbies', 'ecommerce-automotive']],
    ];

    public function run(): void
    {
        $this->call(SellerOwnerRoleSeeder::class);

        $password = app()->environment('local') && env('DEMO_ADMIN_PASSWORD')
            ? (string) env('DEMO_ADMIN_PASSWORD')
            : Str::random(32);

        foreach (self::SHOPS as $shop) {
            $user = User::query()->updateOrCreate(['email' => $shop['email']], [
                'name' => $shop['name'],
                'password' => Hash::make($password),
                'user_type' => 'vendor',
                'status' => 'active',
            ]);
            $user->forceFill(['email_verified_at' => $user->email_verified_at ?? now()])->save();

            $seller = Seller::query()->updateOrCreate(['slug' => $shop['slug']], [
                'user_id' => $user->id,
                'display_name' => $shop['name'],
                'contact_email' => $shop['email'],
                'status' => 'active',
            ]);

            // Products of the shop's top-level categories (and their sub-categories) that no seller owns yet.
            EcommerceProduct::query()
                ->whereNull('seller_id')
                ->whereHas('categories', fn ($query) => $query
                    ->whereIn('categories.slug', $shop['categories'])
                    ->orWhereHas('parent', fn ($parent) => $parent->whereIn('slug', $shop['categories'])))
                ->update(['seller_id' => $seller->id]);
        }
    }
}
