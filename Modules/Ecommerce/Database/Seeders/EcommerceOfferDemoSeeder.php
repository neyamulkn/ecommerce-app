<?php

namespace Modules\Ecommerce\Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceCollection;

class EcommerceOfferDemoSeeder extends Seeder
{
    public const PRODUCT_COUNT = 120;

    /** @return array<int, int> */
    public function run(): array
    {
        return DB::transaction(function (): array {
            $categories = collect([
                ['name' => 'Demo Electronics', 'slug' => 'demo-electronics'],
                ['name' => 'Demo Fashion', 'slug' => 'demo-fashion'],
                ['name' => 'Demo Home & Living', 'slug' => 'demo-home-living'],
                ['name' => 'Demo Sports', 'slug' => 'demo-sports'],
            ])->map(fn (array $category): Category => Category::updateOrCreate(
                ['slug' => $category['slug']],
                [...$category, 'module_key' => 'ecommerce', 'parent_id' => null, 'status' => true],
            ));

            $now = now();
            $rows = collect(range(1, self::PRODUCT_COUNT))->map(function (int $number) use ($now): array {
                $group = (($number - 1) % 4) + 1;
                $regularPrice = 500 + ($number * 37);
                $onSale = $number % 3 !== 0;

                return [
                    'title' => sprintf('Offer Demo Product %03d', $number),
                    'slug' => sprintf('offer-demo-product-%03d', $number),
                    'short_description' => 'Performance-ready demo product for storefront offer pagination.',
                    'description' => '<p>Seeded product used to test offer targeting, pricing and pagination.</p>',
                    'product_type' => 'physical',
                    'cost_price' => round($regularPrice * 0.65, 2),
                    'regular_price' => $regularPrice,
                    'sale_price' => $onSale ? round($regularPrice * 0.92, 2) : null,
                    'sku' => sprintf('OFFER-DEMO-%03d', $number),
                    'condition' => 'new',
                    'stock' => 25 + ($number % 75),
                    'low_stock_threshold' => 5,
                    'unit' => 'Piece',
                    'manage_stock' => true,
                    'allow_backorders' => false,
                    'minimum_order_quantity' => 1,
                    'brand' => 'Demo Brand '.$group,
                    'tags' => json_encode(['offer-demo', 'group-'.$group], JSON_THROW_ON_ERROR),
                    'thumbnail_media_id' => null,
                    'shipping_type' => 'flat',
                    'shipping_cost' => 80,
                    'shipping_time' => '2-4 business days',
                    'shipping_class' => 'Standard',
                    'handling_time' => 1,
                    'contains_battery' => false,
                    'is_fragile' => false,
                    'warranty_profile' => 'none',
                    'return_profile' => '14-days',
                    'variation_attributes' => json_encode([], JSON_THROW_ON_ERROR),
                    'specifications' => json_encode([], JSON_THROW_ON_ERROR),
                    'status' => 'published',
                    'visibility' => 'public',
                    'is_featured' => $number <= 12,
                    'extensions' => json_encode([], JSON_THROW_ON_ERROR),
                    'created_at' => $now,
                    'updated_at' => $now,
                    'deleted_at' => null,
                ];
            })->all();

            DB::table('ecommerce_products')->upsert(
                $rows,
                ['slug'],
                collect(array_keys($rows[0]))
                    ->reject(fn (string $column): bool => in_array($column, ['slug', 'created_at'], true))
                    ->all(),
            );

            $products = DB::table('ecommerce_products')
                ->where('slug', 'like', 'offer-demo-product-%')
                ->orderBy('slug')
                ->get(['id', 'slug']);
            $categoryIds = $categories->pluck('id')->values();
            $categoryRows = $products->values()->map(fn (object $product, int $index): array => [
                'product_id' => $product->id,
                'category_id' => $categoryIds[$index % $categoryIds->count()],
                'is_primary' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all();
            DB::table('ecommerce_product_categories')->insertOrIgnore($categoryRows);

            $manual = EcommerceCollection::withTrashed()->updateOrCreate(
                ['slug' => 'demo-mega-sale-products'],
                [
                    'name' => 'Demo Mega Sale Products',
                    'description' => 'Reusable manual collection with 80 seeded products.',
                    'mode' => 'manual',
                    'visibility' => 'public',
                    'status' => 'active',
                    'rules' => [],
                    'sort_order' => 10,
                    'deleted_at' => null,
                ],
            );
            $manual->products()->sync($products->take(80)->values()->mapWithKeys(
                fn (object $product, int $index): array => [$product->id => ['sort_order' => $index]],
            )->all());

            EcommerceCollection::withTrashed()->updateOrCreate(
                ['slug' => 'demo-brand-one-products'],
                [
                    'name' => 'Demo Brand 1 Products',
                    'description' => 'Dynamic collection resolved at query time.',
                    'mode' => 'dynamic',
                    'visibility' => 'public',
                    'status' => 'active',
                    'rules' => ['brands' => ['Demo Brand 1']],
                    'sort_order' => 20,
                    'deleted_at' => null,
                ],
            );

            $this->command?->info(sprintf(
                'Seeded %d Offer demo products and reusable collections.',
                $products->count(),
            ));

            return $products->pluck('id')->map(fn ($id): int => (int) $id)->all();
        });
    }
}
