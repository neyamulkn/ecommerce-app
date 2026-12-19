<?php

namespace Modules\Ecommerce\Database\Seeders;

use App\Models\Category;
use App\Models\Review;
use App\Services\MediaService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Modules\Ecommerce\Models\EcommerceProduct;
use Throwable;

class EcommerceProductSeeder extends Seeder
{
    public function run(): void
    {
        $catalog = json_decode(File::get(__DIR__.'/demo/catalog.json'), true, 512, JSON_THROW_ON_ERROR);
        $categories = $this->seedCategories($catalog['categories']);
        $shirts = $categories['ecommerce-t-shirts'];
        $phones = $categories['ecommerce-mobile-phones'];
        $digital = $categories['ecommerce-digital-products'];

        $this->seedProduct([
            'title' => 'Premium Cotton T-Shirt',
            'slug' => 'premium-cotton-t-shirt',
            'short_description' => 'Soft, breathable premium cotton T-shirt for everyday comfort.',
            'description' => '<p>A comfortable everyday T-shirt made from combed cotton.</p>',
            'cost_price' => 8,
            'regular_price' => 19.99,
            'sale_price' => 14.99,
            'sku' => 'TSHIRT-001',
            'stock' => 40,
            'brand' => 'No Brand',
            'tags' => ['cotton', 't-shirt', 'summer'],
            'shipping_cost' => 4.99,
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
            'cost_price' => 170,
            'regular_price' => 249.99,
            'sale_price' => 219.99,
            'sku' => 'NOVA-X5',
            'stock' => 25,
            'brand' => 'No Brand',
            'tags' => ['android', 'smartphone', 'dual-sim'],
            'shipping_cost' => 6.99,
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
            'regular_price' => 12.99,
            'sale_price' => 8.99,
            'sku' => 'DIGI-PLANNER-01',
            'stock' => 9999,
            'manage_stock' => false,
            'brand' => 'No Brand',
            'tags' => ['planner', 'download', 'marketing'],
            'digital_file_type' => 'url',
            'digital_file_url' => 'https://example.com/download-after-purchase',
            'status' => 'published',
        ], $digital->id);

        foreach ($catalog['products'] as $index => $item) {
            if (isset($item['title'])) {
                $this->seedProduct([
                    'title' => $item['title'],
                    'slug' => $item['slug'],
                    'short_description' => $item['title'].' from '.$item['brand'].', backed by our easy returns.',
                    'description' => '<p>'.e($item['title']).' by '.e($item['brand']).'. Quality checked and shipped from our local warehouse.</p>',
                    'cost_price' => round($item['regular_price'] * .55),
                    'regular_price' => $item['regular_price'],
                    'sale_price' => $item['sale_price'] ?? null,
                    'sku' => strtoupper(substr(str_replace('-', '', $item['slug']), 0, 10)).'-'.($index + 1),
                    'stock' => $item['stock'],
                    'brand' => $item['brand'],
                    'tags' => $item['tags'] ?? [],
                    'shipping_cost' => 4.99,
                    'package_weight' => $item['package_weight'] ?? null,
                    'package_length' => $item['package_size'][0] ?? null,
                    'package_width' => $item['package_size'][1] ?? null,
                    'package_height' => $item['package_size'][2] ?? null,
                    'status' => 'published',
                    'is_featured' => (bool) ($item['featured'] ?? false),
                ], $categories[$item['category']]->id);
            }

            $product = EcommerceProduct::query()->where('slug', $item['slug'])->first();
            if ($product) {
                $this->attachImage($product);
                $this->seedReviews($product);
                $this->seedOptionVariants($product, $item['options'] ?? []);
            }
        }
    }

    /**
     * @param  list<array{slug: string, name: string, parent?: string, icon?: string, sort_order?: int}>  $definitions
     * @return array<string, Category>
     */
    private function seedCategories(array $definitions): array
    {
        $categories = [];

        foreach ($definitions as $definition) {
            $categories[$definition['slug']] = Category::updateOrCreate(
                ['slug' => $definition['slug']],
                [
                    'name' => $definition['name'],
                    'module_key' => 'ecommerce',
                    'parent_id' => isset($definition['parent']) ? $categories[$definition['parent']]->id : null,
                    'icon' => $definition['icon'] ?? null,
                    'sort_order' => $definition['sort_order'] ?? 0,
                    'status' => true,
                ],
            );
        }

        return $categories;
    }

    /** Sample product art (demo/images/<slug>.svg) is added to the media library once. */
    private function attachImage(EcommerceProduct $product): void
    {
        $file = __DIR__.'/demo/images/'.$product->slug.'.svg';
        if ($product->thumbnail_media_id || ! File::isFile($file)) {
            return;
        }

        try {
            $media = app(MediaService::class)->upload(
                new UploadedFile($file, $product->slug.'.svg', 'image/svg+xml', null, true),
                ['title' => $product->title, 'alt_text' => $product->title, 'library_visible' => true],
            );
            $product->forceFill(['thumbnail_media_id' => $media->id])->save();
        } catch (Throwable $exception) {
            // Sample images are optional: the store still works with the card placeholder.
            report($exception);
        }
    }

    /** A few approved sample reviews, so product cards show a star rating. */
    private function seedReviews(EcommerceProduct $product): void
    {
        $reviewable = ['reviewable_type' => $product->getMorphClass(), 'reviewable_id' => $product->id];
        if (Review::query()->where($reviewable)->exists()) {
            return;
        }

        $seed = crc32($product->slug);
        $names = ['Ayesha Rahman', 'Tanvir Hasan', 'Nusrat Jahan', 'Rafiq Islam', 'Sadia Akter', 'Imran Hossain'];
        $comments = [
            'Great quality for the price, delivered quickly.',
            'Exactly as described. Would buy again.',
            'Works well, packaging was neat and safe.',
            'Good value. Customer support answered fast.',
            'Very happy with this purchase.',
        ];

        for ($i = 0, $count = 3 + $seed % 4; $i < $count; $i++) {
            Review::query()->create([
                ...$reviewable,
                'module_key' => 'product',
                'name' => $names[($seed + $i) % count($names)],
                'title' => 'Verified purchase',
                'rating' => ($seed >> $i) % 5 === 0 ? 4 : 5,
                'comment' => $comments[($seed + $i) % count($comments)],
                'is_verified' => true,
                'status' => 'approved',
                'approved_at' => now(),
            ]);
        }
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

    /**
     * Variants for every combination of the catalog's options, e.g. Color × Size. A value may be
     * {"name": "16 GB / 512 GB", "add": 150} to cost more than the base price. Skipped when the product has variants.
     *
     * @param  list<array{name: string, values: list<string|array{name: string, add?: float}>}>  $options
     */
    private function seedOptionVariants(EcommerceProduct $product, array $options): void
    {
        if ($options === [] || $product->variants()->exists()) {
            return;
        }

        $attributes = array_map(fn (array $option): array => [
            'attributeId' => Str::slug($option['name']),
            'name' => $option['name'],
            'values' => array_map(fn ($value): array => is_array($value)
                ? ['id' => Str::slug($value['name']), 'name' => $value['name'], 'add' => (float) ($value['add'] ?? 0)]
                : ['id' => Str::slug($value), 'name' => $value, 'add' => 0.0], $option['values']),
        ], $options);

        $combinations = [[]];
        foreach ($attributes as $attribute) {
            $next = [];
            foreach ($combinations as $combination) {
                foreach ($attribute['values'] as $value) {
                    $next[] = [...$combination, ['attribute' => $attribute, 'value' => $value]];
                }
            }
            $combinations = $next;
        }

        $product->update(['variation_attributes' => array_map(fn (array $attribute): array => [
            'attributeId' => $attribute['attributeId'],
            'name' => $attribute['name'],
            'values' => array_map(fn (array $value): array => ['id' => $value['id'], 'name' => $value['name']], $attribute['values']),
        ], $attributes)]);

        $stock = max(2, intdiv((int) $product->stock, count($combinations)));
        foreach ($combinations as $index => $combination) {
            $add = array_sum(array_map(fn (array $part): float => $part['value']['add'], $combination));
            $product->variants()->create([
                'combination' => array_map(fn (array $part): array => [
                    'attributeId' => $part['attribute']['attributeId'],
                    'attributeName' => $part['attribute']['name'],
                    'value' => ['id' => $part['value']['id'], 'name' => $part['value']['name']],
                ], $combination),
                'sku' => $product->sku.'-'.strtoupper(implode('-', array_map(fn (array $part): string => Str::limit(str_replace('-', '', $part['value']['id']), 4, ''), $combination))),
                'cost_price' => $product->cost_price,
                'regular_price' => round((float) $product->regular_price + $add, 2),
                'sale_price' => $product->sale_price !== null ? round((float) $product->sale_price + $add, 2) : null,
                // Varied stock, one combination sold out, so the product page shows real choices.
                'stock' => $index === count($combinations) - 1 && count($combinations) > 2 ? 0 : $stock + ($index % 3) * 3,
                'low_stock_threshold' => 3,
                'is_active' => true,
                'sort_order' => $index,
            ]);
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
            'cost_price' => 8,
            'regular_price' => 19.99,
            'sale_price' => 14.99,
            'stock' => $stock,
            'low_stock_threshold' => 5,
            'is_active' => true,
        ];
    }
}
