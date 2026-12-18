<?php

namespace Modules\Ecommerce\Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;
use Modules\Ecommerce\Models\EcommerceProduct;

class EcommerceProductSeeder extends Seeder
{
    public function run(): void
    {
        $electronics = $this->category('Electronics', 'ecommerce-electronics');
        $phones = $this->category('Mobile Phones', 'ecommerce-mobile-phones', $electronics->id);
        $fashion = $this->category('Fashion', 'ecommerce-fashion');
        $shirts = $this->category('T-Shirts', 'ecommerce-t-shirts', $fashion->id);
        $digital = $this->category('Digital Products', 'ecommerce-digital-products');

        $this->seedProduct([
            'title' => 'Premium Cotton T-Shirt',
            'slug' => 'premium-cotton-t-shirt',
            'short_description' => 'Soft, breathable premium cotton T-shirt for everyday comfort.',
            'description' => '<p>A comfortable everyday T-shirt made from combed cotton.</p>',
            'cost_price' => 650,
            'regular_price' => 1200,
            'sale_price' => 999,
            'sku' => 'TSHIRT-001',
            'stock' => 40,
            'brand' => 'No Brand',
            'tags' => ['cotton', 't-shirt', 'summer'],
            'shipping_cost' => 80,
            'weight' => .25,
            'package_weight' => .35,
            'status' => 'published',
            'is_featured' => true,
            'variation_attributes' => [
                ['attributeId' => 'color', 'values' => [['id' => 'black', 'name' => 'Black'], ['id' => 'white', 'name' => 'White']]],
                ['attributeId' => 'size', 'values' => [['id' => 'm', 'name' => 'M'], ['id' => 'l', 'name' => 'L']]],
            ],
            'specifications' => [
                ['name' => 'General', 'items' => [['name' => 'Material', 'value' => '100% combed cotton'], ['name' => 'Fit', 'value' => 'Regular']]],
            ],
        ], $shirts->id, [
            $this->variant('Black / M', 'TSHIRT-BLK-M', 18),
            $this->variant('Black / L', 'TSHIRT-BLK-L', 12),
            $this->variant('White / M', 'TSHIRT-WHT-M', 6),
            $this->variant('White / L', 'TSHIRT-WHT-L', 4),
        ]);

        $this->seedProduct([
            'title' => 'Nova X5 Android Smartphone',
            'slug' => 'nova-x5-android-smartphone',
            'short_description' => 'Large-display dual-SIM smartphone with reliable all-day battery life.',
            'description' => '<p>Designed for calls, entertainment and everyday productivity.</p>',
            'cost_price' => 9200,
            'regular_price' => 12990,
            'sale_price' => 11990,
            'sku' => 'NOVA-X5',
            'stock' => 25,
            'brand' => 'No Brand',
            'tags' => ['android', 'smartphone', 'dual-sim'],
            'shipping_cost' => 120,
            'weight' => .19,
            'package_weight' => .42,
            'contains_battery' => true,
            'warranty_profile' => 'seller-6-months',
            'status' => 'published',
            'specifications' => [
                ['name' => 'Display & performance', 'items' => [['name' => 'Display', 'value' => '6.7 inch'], ['name' => 'Memory', 'value' => '4 GB RAM / 64 GB storage']]],
            ],
        ], $phones->id);

        $this->seedProduct([
            'title' => 'Social Media Content Planner',
            'slug' => 'social-media-content-planner',
            'short_description' => 'A downloadable planner for organizing monthly social media content.',
            'description' => '<p>Includes editable planning sheets and publishing checklists.</p>',
            'product_type' => 'digital',
            'cost_price' => 0,
            'regular_price' => 750,
            'sale_price' => 590,
            'sku' => 'DIGI-PLANNER-01',
            'stock' => 9999,
            'manage_stock' => false,
            'brand' => 'No Brand',
            'tags' => ['planner', 'download', 'marketing'],
            'digital_file_type' => 'url',
            'digital_file_url' => 'https://example.com/download-after-purchase',
            'status' => 'published',
        ], $digital->id);
    }

    private function category(string $name, string $slug, ?int $parentId = null): Category
    {
        return Category::updateOrCreate(
            ['slug' => $slug],
            ['name' => $name, 'module_key' => 'ecommerce', 'parent_id' => $parentId, 'status' => true],
        );
    }

    private function seedProduct(array $values, int $categoryId, array $variants = []): void
    {
        $defaults = [
            'description' => null,
            'product_type' => 'physical',
            'cost_price' => null,
            'sale_price' => null,
            'barcode' => null,
            'condition' => 'new',
            'stock' => 0,
            'low_stock_threshold' => 5,
            'unit' => 'Piece',
            'manage_stock' => true,
            'allow_backorders' => false,
            'minimum_order_quantity' => 1,
            'maximum_order_quantity' => null,
            'maximum_per_customer' => null,
            'brand' => null,
            'tags' => [],
            'thumbnail_media_id' => null,
            'shipping_type' => 'flat',
            'shipping_cost' => 0,
            'shipping_time' => '2-4 business days',
            'shipping_class' => 'Standard',
            'handling_time' => 1,
            'contains_battery' => false,
            'is_fragile' => false,
            'warranty_profile' => 'none',
            'return_profile' => '14-days',
            'variation_attributes' => [],
            'specifications' => [],
            'extensions' => [],
            'status' => 'draft',
            'visibility' => 'public',
            'is_featured' => false,
        ];

        $product = EcommerceProduct::firstOrCreate(['slug' => $values['slug']], [...$defaults, ...$values]);
        if (! $product->wasRecentlyCreated) {
            return;
        }

        $product->categories()->sync([$categoryId => ['is_primary' => true]]);
        foreach ($variants as $index => $variant) {
            $product->variants()->create([...$variant, 'sort_order' => $index]);
        }
    }

    private function variant(string $label, string $sku, int $stock): array
    {
        [$color, $size] = explode(' / ', $label);

        return [
            'combination' => [
                ['attributeId' => 'color', 'value' => ['id' => strtolower($color), 'name' => $color]],
                ['attributeId' => 'size', 'value' => ['id' => strtolower($size), 'name' => $size]],
            ],
            'sku' => $sku,
            'cost_price' => 650,
            'regular_price' => 1200,
            'sale_price' => 999,
            'stock' => $stock,
            'low_stock_threshold' => 5,
            'is_active' => true,
        ];
    }
}
