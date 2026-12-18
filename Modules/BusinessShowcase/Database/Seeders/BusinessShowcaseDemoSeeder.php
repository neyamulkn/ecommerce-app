<?php

namespace Modules\BusinessShowcase\Database\Seeders;

use App\Models\Category;
use App\Models\Media;
use App\Services\SiteSettingService;
use App\Services\SocialSettingsService;
use App\Support\MediaStorage;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\BusinessShowcase\Models\BusinessShowcaseBrand;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;
use Modules\BusinessShowcase\Models\BusinessShowcaseProduct;
use Modules\BusinessShowcase\Models\BusinessShowcaseProductReview;

class BusinessShowcaseDemoSeeder extends Seeder
{
    public function run(): void
    {
        $this->publishClientAssets();
        $this->seedClientSettings();

        DB::transaction(function (): void {
            $categories = $this->seedCategories();
            $brands = $this->seedBrands();

            $this->seedProducts($categories, $brands);
            $this->seedEntries();
        });
    }

    private function publishClientAssets(): void
    {
        $sourceDirectory = base_path('Modules/BusinessShowcase/Resources/assets/trustcool');
        $filesystem = MediaStorage::filesystem('public');

        foreach (glob($sourceDirectory.DIRECTORY_SEPARATOR.'*') ?: [] as $source) {
            if (! is_file($source)) {
                continue;
            }

            $filesystem->put($this->assetPath(basename($source)), file_get_contents($source));
        }
    }

    private function seedClientSettings(): void
    {
        $logo = $this->assetUrl('trustcool-logo.png');
        $branding = site_settings('branding_settings', [], null, true);
        $branding = is_array($branding) ? $branding : [];

        if (($branding['main_logo'] ?? null) !== $logo) {
            $branding['main_logo'] = $logo;
            SiteSettingService::updateOrCreate('branding_settings', $branding);
            SiteSettingService::forgetCache('branding_settings');
        }

        $site = site_settings('site_settings', [], null, true);
        $site = is_array($site) ? $site : [];
        $defaults = [
            'site_name' => 'TrustCool Cold Chain Solution Ltd',
            'company_legal_name' => 'TrustCool Cold Chain Solution Ltd',
            'site_tagline' => 'Commercial Refrigeration & Cold Chain Solutions',
            'site_url' => 'https://www.trustcoolbd.com',
            'phone' => '+880 1313 426256',
            'whatsapp_number' => '+880 1313 426256',
            'contact_email' => 'info@trustcoolbd.com',
            'sales_email' => 'info@trustcoolbd.com',
            'office_address' => 'House #20, Road #9B, Nikunja-1, Dhaka, Bangladesh 1229',
        ];

        foreach ($defaults as $key => $value) {
            $isLocalSiteUrl = $key === 'site_url'
                && in_array($site[$key] ?? null, ['http://localhost', 'https://gofly-app.test'], true);

            if (blank($site[$key] ?? null) || $isLocalSiteUrl || ($key === 'site_name' && $site[$key] === 'My Application')) {
                $site[$key] = $value;
            }
        }

        SiteSettingService::updateOrCreate('site_settings', $site);
        SiteSettingService::forgetCache('site_settings');

        $socialSettings = app(SocialSettingsService::class);
        $socialLinks = collect($socialSettings->all()['social_links'] ?? [])->keyBy('platform');

        foreach ([
            'facebook' => 'https://www.facebook.com/profile.php?id=61588792813765',
            'instagram' => 'https://www.instagram.com/trustcool.bd/',
            'linkedin' => 'https://www.linkedin.com/company/trustcool/',
            'youtube' => 'https://www.youtube.com/@TrustCoolbd',
        ] as $platform => $url) {
            if (! $socialLinks->has($platform)) {
                $socialLinks->put($platform, compact('platform', 'url'));
            }
        }

        $socialSettings->update(['social_links' => $socialLinks->values()->all()]);
    }

    private function seedCategories(): array
    {
        $items = [
            ['Cold Room', 'bs-cold-rooms', 'Turnkey chilled and frozen storage rooms for commercial operations.', 'cold-chain-solutions-banner.jpeg'],
            ['Commercial Refrigerator', 'bs-commercial-refrigerators', 'Upright, counter and worktable refrigeration for professional kitchens.', 'commercial-upright-refrigerator-d1-0l4-cdf-spec.jpeg'],
            ['Ice Maker', 'bs-ice-makers', 'Commercial cube ice makers for restaurants, hotels and catering.', 'commercial-refrigeration-range.jpeg'],
            ['Display Chillers', 'bs-display-chillers', 'Glass-door display refrigeration for retail and food service.', 'cake-display-chiller.jpeg'],
            ['Blast Chiller', 'bs-blast-chillers-freezers', 'Rapid chilling and freezing equipment for food safety and production.', 'roll-in-blast-chiller-double.jpeg'],
            ['Ice Cream & Slush Machines', 'bs-ice-cream-slush-machines', 'Frozen dessert and beverage equipment for high-volume service.', 'gelato-display-freezer-range.jpeg'],
            ['Juice & Beverage Dispensers', 'bs-juice-beverage-dispensers', 'Chilled beverage dispensing equipment for cafes and buffets.', 'back-bar-beverage-cooler-bbc-2-spec.jpeg'],
            ['Chest Freezer', 'bs-chest-freezers', 'Reliable frozen storage for shops, restaurants and warehouses.', 'trustcool-product-range.jpeg'],
            ['Bottle Coolers', 'bs-bottle-coolers', 'Compact bottle and bar coolers for fast beverage service.', 'back-bar-beverage-cooler-bbc-2-spec.jpeg'],
            ['Supermarket Cooler', 'bs-supermarket-coolers', 'Commercial display coolers for supermarkets and grocery stores.', 'commercial-refrigeration-range.jpeg'],
            ['Supermarket Equipment', 'bs-supermarket-equipment', 'Display, storage and merchandising equipment for modern retail.', 'trustcool-product-range.jpeg'],
        ];

        $categories = [];

        foreach ($items as $index => [$name, $slug, $description, $image]) {
            $category = Category::withTrashed()->updateOrCreate(
                ['slug' => $slug],
                [
                    'module_key' => 'business-showcase',
                    'name' => $name,
                    'description' => $description,
                    'image' => $this->assetUrl($image),
                    'status' => true,
                    'sort_order' => $index + 1,
                    'meta_title' => "{$name} | Product Catalogue",
                    'meta_description' => $description,
                ]
            );
            $category->restore();
            $categories[$slug] = $category;
        }

        return $categories;
    }

    private function seedBrands(): array
    {
        $items = [
            [
                'name' => 'TrustCool',
                'slug' => 'trustcool',
                'logo' => $this->assetUrl('trustcool-logo.png'),
                'description' => 'Commercial cold-chain and refrigeration solutions for demanding operations.',
                'website_url' => 'https://www.trustcoolbd.com',
            ],
            [
                'name' => 'PolarTech',
                'slug' => 'polartech',
                'description' => 'Professional cooling equipment focused on consistent performance and efficiency.',
            ],
            [
                'name' => 'CoolMaster',
                'slug' => 'coolmaster',
                'description' => 'Practical food-service refrigeration and beverage equipment.',
            ],
        ];

        $brands = [];

        foreach ($items as $index => $item) {
            $brand = BusinessShowcaseBrand::withTrashed()->updateOrCreate(
                ['slug' => $item['slug']],
                [...$item, 'status' => true, 'sort_order' => $index + 1]
            );
            $brand->restore();
            $brands[$item['slug']] = $brand;
        }

        return $brands;
    }

    private function seedProducts(array $categories, array $brands): void
    {
        $products = $this->products();

        foreach ($products as $index => $item) {
            $specifications = $item['specifications'];
            $gallery = $item['gallery'] ?? [];
            unset($item['specifications'], $item['gallery']);

            $categorySlug = $item['category'];
            $brandSlug = $item['brand'];
            unset($item['category'], $item['brand']);

            $product = BusinessShowcaseProduct::withTrashed()->updateOrCreate(
                ['slug' => $item['slug']],
                [
                    ...$item,
                    'category_id' => $categories[$categorySlug]->id,
                    'brand_id' => $brands[$brandSlug]->id,
                    'show_price' => false,
                    'status' => 'published',
                    'is_featured' => $index < 4,
                    'inquiry_mode' => 'whatsapp',
                    'inquiry_value' => null,
                    'published_at' => now()->subDays(count($products) - $index),
                    'meta_title' => $item['name'],
                    'meta_description' => $item['short_description'],
                ]
            );
            $product->restore();

            $product->specifications()->delete();
            $product->specifications()->createMany(
                collect($specifications)
                    ->values()
                    ->map(fn (array $specification, int $sortOrder): array => [
                        ...$specification,
                        'group_name' => null,
                        'sort_order' => $sortOrder + 1,
                    ])
                    ->all()
            );

            $this->syncGallery($product, $gallery);

            if ($index === 0) {
                foreach ([
                    ['reviewer_name' => 'Demo Customer', 'reviewer_email' => 'demo.customer@example.com', 'rating' => 5, 'review' => 'Reliable output and straightforward operation. The unit has been a good fit for daily commercial use.'],
                    ['reviewer_name' => 'Demo Restaurant', 'reviewer_email' => 'demo.restaurant@example.com', 'rating' => 4, 'review' => 'Good capacity and build quality. Installation guidance was helpful for planning the final placement.'],
                ] as $review) {
                    BusinessShowcaseProductReview::withTrashed()->updateOrCreate(
                        ['product_id' => $product->id, 'reviewer_email' => $review['reviewer_email']],
                        [...$review, 'status' => 'approved', 'approved_at' => now()]
                    )->restore();
                }
            }
        }
    }

    private function syncGallery(BusinessShowcaseProduct $product, array $files): void
    {
        foreach (array_values($files) as $sortOrder => $filename) {
            $path = $this->assetPath($filename);
            $absolutePath = MediaStorage::absolutePath($path, 'public');

            if (! is_file($absolutePath)) {
                continue;
            }

            $imageSize = getimagesize($absolutePath) ?: [];
            $title = str($filename)->beforeLast('.')->replace(['-', '_'], ' ')->title()->toString();
            $media = Media::withTrashed()->updateOrCreate(
                ['disk' => 'public', 'path' => $path],
                [
                    'filename' => $filename,
                    'original_name' => $filename,
                    'title' => $title,
                    'mime_type' => mime_content_type($absolutePath) ?: 'image/jpeg',
                    'size' => filesize($absolutePath),
                    'size_bytes' => filesize($absolutePath),
                    'checksum' => hash_file('sha256', $absolutePath),
                    'width' => $imageSize[0] ?? null,
                    'height' => $imageSize[1] ?? null,
                    'alt_text' => $product->name,
                ]
            );
            $media->restore();

            $product->gallery()->syncWithoutDetaching([
                $media->id => [
                    'collection' => 'gallery',
                    'alt_text' => $product->name,
                    'sort_order' => $sortOrder + 1,
                ],
            ]);
        }
    }

    private function assetPath(string $filename): string
    {
        return 'business-showcase/trustcool/'.ltrim($filename, '/');
    }

    private function assetUrl(string $filename): string
    {
        return MediaStorage::url($this->assetPath($filename), 'public') ?? '';
    }

    private function seedEntries(): void
    {
        foreach ($this->entries() as $index => $item) {
            $entry = BusinessShowcaseEntry::withTrashed()->updateOrCreate(
                ['entry_type' => $item['entry_type'], 'slug' => $item['slug']],
                [
                    ...$item,
                    'status' => 'published',
                    'is_featured' => $item['is_featured'] ?? false,
                    'sort_order' => $index + 1,
                    'meta_title' => $item['title'],
                    'meta_description' => $item['short_description'],
                ]
            );
            $entry->restore();
        }
    }

    private function products(): array
    {
        return [
            [
                'category' => 'bs-bottle-coolers',
                'brand' => 'trustcool',
                'name' => 'Back-Bar Beverage Cooler BBC-2',
                'slug' => 'trustcool-back-bar-beverage-cooler-bbc-2',
                'sku' => 'TC-BBC-2',
                'model' => 'BBC-2',
                'short_description' => 'Compact two-door back-bar beverage cooler with LED illumination and digital temperature control.',
                'description' => '<p>The TrustCool BBC-2 is designed for bars, restaurants, hotels and food-service counters that need compact, visible beverage storage.</p><p>Adjustable shelving, double-glass doors and a digital controller support convenient daily operation.</p>',
                'thumbnail' => $this->assetUrl('back-bar-beverage-cooler-bbc-2-spec.jpeg'),
                'specifications' => [
                    ['label' => 'Gross Capacity', 'value' => 'Approx. 191 L'],
                    ['label' => 'Doors', 'value' => '2 double-glass doors'],
                    ['label' => 'Shelves', 'value' => '4 adjustable shelves'],
                    ['label' => 'Temperature Range', 'value' => '2°C to 8°C'],
                    ['label' => 'Controller', 'value' => 'Digital controller'],
                    ['label' => 'Refrigerant', 'value' => 'R290'],
                    ['label' => 'Power Consumption', 'value' => '160 W'],
                    ['label' => 'Dimensions', 'value' => '900 × 550 × 860 mm'],
                ],
            ],
            [
                'category' => 'bs-blast-chillers-freezers',
                'brand' => 'trustcool',
                'name' => 'Roll-In Blast Chiller / Freezer TC-RBC20',
                'slug' => 'trustcool-roll-in-blast-chiller-freezer-tc-rbc20',
                'sku' => 'TC-RBC20',
                'model' => 'TC-RBC20',
                'short_description' => 'Heavy-duty 20-tray roll-in blast chiller and freezer for rapid, controlled commercial cooling.',
                'description' => '<p>Built for hotels, restaurants, catering, bakeries, supermarkets and food production, the TC-RBC20 combines rapid cooling with stainless-steel construction and digital control.</p>',
                'thumbnail' => $this->assetUrl('roll-in-blast-chiller-double.jpeg'),
                'gallery' => [
                    'roll-in-blast-chiller-single.jpeg',
                    'roll-in-blast-chiller-tc-rbc20-spec.jpeg',
                ],
                'specifications' => [
                    ['label' => 'Capacity', 'value' => '20 trays (GN 1/1)'],
                    ['label' => 'Temperature Range', 'value' => '+90°C to -18°C'],
                    ['label' => 'Chilling Time', 'value' => '+90°C to +3°C in ≤ 90 min'],
                    ['label' => 'Freezing Time', 'value' => '+90°C to -18°C in ≤ 240 min'],
                    ['label' => 'Refrigerant', 'value' => 'R404A / R290'],
                    ['label' => 'Voltage', 'value' => '380–415 V / 50 Hz / 3 Ph'],
                    ['label' => 'Power', 'value' => '7.5 kW'],
                    ['label' => 'Material', 'value' => 'SS304 stainless steel'],
                    ['label' => 'Dimensions', 'value' => '1400 × 1200 × 2150 mm'],
                ],
            ],
            [
                'category' => 'bs-commercial-refrigerators',
                'brand' => 'trustcool',
                'name' => 'Commercial Upright Refrigerator / Freezer Cabinet',
                'slug' => 'trustcool-commercial-upright-refrigerator-freezer-d1-0l4-cdf',
                'sku' => 'TC-D1.0L4-CDF',
                'model' => 'D1.0L4-CDF',
                'short_description' => 'Four-door commercial upright cabinet with adjustable shelving and digital temperature control.',
                'description' => '<p>A vertical, space-efficient storage cabinet for restaurant kitchens, hotels, catering operations, supermarkets and other food-service businesses.</p>',
                'thumbnail' => $this->assetUrl('commercial-upright-refrigerator-d1-0l4-cdf-spec.jpeg'),
                'specifications' => [
                    ['label' => 'Gross Capacity', 'value' => 'Approx. 866 L'],
                    ['label' => 'Doors', 'value' => '4'],
                    ['label' => 'Temperature Range', 'value' => '-18°C to -6°C'],
                    ['label' => 'Controller', 'value' => 'Digital controller'],
                    ['label' => 'Interior Light', 'value' => 'LED illumination'],
                    ['label' => 'Refrigerant', 'value' => 'R290'],
                    ['label' => 'Power Consumption', 'value' => '676 W'],
                    ['label' => 'Dimensions', 'value' => '1220 × 760 × 1945 mm'],
                ],
            ],
            [
                'category' => 'bs-ice-cream-slush-machines',
                'brand' => 'trustcool',
                'name' => 'Gelato Display Freezer TC-GD15',
                'slug' => 'trustcool-gelato-display-freezer-tc-gd15',
                'sku' => 'TC-GD15',
                'model' => 'TC-GD15',
                'short_description' => 'Fifteen-pan gelato display freezer with curved glass, LED lighting and automatic defrost.',
                'description' => '<p>The TC-GD15 keeps gelato, ice cream and frozen desserts clearly visible while maintaining stable display temperatures for professional service.</p>',
                'thumbnail' => $this->assetUrl('gelato-display-freezer-curved.jpeg'),
                'gallery' => [
                    'gelato-display-freezer-straight.jpeg',
                    'gelato-display-freezer-range.jpeg',
                    'gelato-display-freezer-tc-gd15-spec.jpeg',
                ],
                'specifications' => [
                    ['label' => 'Display Capacity', 'value' => '15 pans'],
                    ['label' => 'Temperature Range', 'value' => '-18°C to -16°C'],
                    ['label' => 'Refrigerant', 'value' => 'R290'],
                    ['label' => 'Cooling System', 'value' => 'Fan cooling'],
                    ['label' => 'Defrost', 'value' => 'Automatic'],
                    ['label' => 'Lighting', 'value' => 'LED'],
                    ['label' => 'Power Supply', 'value' => '220–240 V / 50 Hz'],
                    ['label' => 'Power Consumption', 'value' => '1.2 kW'],
                    ['label' => 'Dimensions', 'value' => '1500 × 850 × 1250 mm'],
                ],
            ],
            [
                'category' => 'bs-display-chillers',
                'brand' => 'trustcool',
                'name' => 'Commercial Cake Display Chiller',
                'slug' => 'trustcool-commercial-cake-display-chiller',
                'sku' => 'TC-CDC-01',
                'model' => 'CDC Series',
                'short_description' => 'Illuminated glass cake display chiller for bakeries, cafés, restaurants and dessert counters.',
                'description' => '<p>A professional display cabinet that presents cakes and desserts clearly while keeping products chilled and ready for service.</p>',
                'thumbnail' => $this->assetUrl('cake-display-chiller.jpeg'),
                'specifications' => [
                    ['label' => 'Product Type', 'value' => 'Cake display chiller'],
                    ['label' => 'Display', 'value' => 'Multi-level glass display'],
                    ['label' => 'Lighting', 'value' => 'Interior LED illumination'],
                    ['label' => 'Application', 'value' => 'Bakery, café and dessert display'],
                ],
            ],
            [
                'category' => 'bs-ice-makers',
                'brand' => 'trustcool',
                'name' => 'Commercial Ice Maker 130KG',
                'slug' => 'demo-commercial-ice-maker-130kg',
                'sku' => 'TC-ICE-130',
                'model' => 'ICE-M165F',
                'short_description' => 'High-capacity automatic cube ice maker for hotels, restaurants and catering operations.',
                'description' => '<p>A dependable commercial ice maker designed for continuous service. Its automatic controls, integrated filtration and large storage bin make it suitable for busy hospitality environments.</p><p>Contact the company on WhatsApp for availability, installation requirements and a tailored quotation.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/05/Untitled-3-01-24.png',
                'gallery' => ['official-ice-machine-campaign.jpg'],
                'specifications' => [
                    ['group_name' => 'Performance', 'label' => 'Ice Output', 'value' => '165 kg / 24 hours'],
                    ['group_name' => 'Performance', 'label' => 'Storage Capacity', 'value' => '130 kg'],
                    ['group_name' => 'Performance', 'label' => 'Ice per Cycle', 'value' => '156 cubes'],
                    ['group_name' => 'Electrical', 'label' => 'Power', 'value' => '650 W'],
                    ['group_name' => 'General', 'label' => 'Operation', 'value' => 'Fully automatic with filter'],
                    ['group_name' => 'Dimensions', 'label' => 'Unit Size', 'value' => '712 x 773 x 684 mm'],
                ],
            ],
            [
                'category' => 'bs-ice-makers',
                'brand' => 'polartech',
                'name' => 'Commercial Ice Maker 55KG',
                'slug' => 'demo-commercial-ice-maker-55kg',
                'sku' => 'PT-ICE-055',
                'model' => 'PT-IM55',
                'short_description' => 'Compact commercial cube ice maker for cafes, bars and small restaurants.',
                'description' => '<p>A space-efficient ice maker for counters and compact preparation areas. Automatic operation supports consistent daily production with minimal supervision.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/05/Untitled-3-01-23.png',
                'specifications' => [
                    ['group_name' => 'Performance', 'label' => 'Ice Output', 'value' => '55 kg / 24 hours'],
                    ['group_name' => 'General', 'label' => 'Ice Shape', 'value' => 'Cube'],
                    ['group_name' => 'General', 'label' => 'Operation', 'value' => 'Automatic'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
            [
                'category' => 'bs-commercial-refrigerators',
                'brand' => 'trustcool',
                'name' => '3-Door Pizza Counter Refrigerator',
                'slug' => 'demo-3-door-pizza-counter-refrigerator',
                'sku' => 'TC-PCR-03',
                'model' => 'PCR-1800',
                'short_description' => 'Stainless-steel refrigerated preparation counter with three doors and a durable work surface.',
                'description' => '<p>Designed for pizza, bakery and sandwich preparation lines, this counter combines chilled storage with a hygienic stainless-steel workspace.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/3-Door-Pizza-Counter-Refrigerator.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Doors', 'value' => '3'],
                    ['group_name' => 'General', 'label' => 'Body Material', 'value' => 'Stainless steel'],
                    ['group_name' => 'Performance', 'label' => 'Temperature', 'value' => '2 to 8 C'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
            [
                'category' => 'bs-display-chillers',
                'brand' => 'polartech',
                'name' => '4-Door Glass Display Refrigerator',
                'slug' => 'demo-4-door-glass-display-refrigerator',
                'sku' => 'PT-GDR-04',
                'model' => 'GDR-2200',
                'short_description' => 'Large glass-door merchandiser for supermarkets, convenience stores and beverage displays.',
                'description' => '<p>A high-visibility refrigerated display with adjustable shelving and bright interior lighting for organised retail presentation.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/Untitled-4.webp',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Doors', 'value' => '4 glass doors'],
                    ['group_name' => 'General', 'label' => 'Shelves', 'value' => 'Adjustable'],
                    ['group_name' => 'Performance', 'label' => 'Temperature', 'value' => '0 to 10 C'],
                    ['group_name' => 'Electrical', 'label' => 'Lighting', 'value' => 'LED'],
                ],
            ],
            [
                'category' => 'bs-commercial-refrigerators',
                'brand' => 'coolmaster',
                'name' => '2-Door Undercounter Chiller',
                'slug' => 'demo-2-door-undercounter-chiller',
                'sku' => 'CM-UC-02',
                'model' => 'UC-1200',
                'short_description' => 'Compact undercounter refrigerated storage for bars and professional kitchens.',
                'description' => '<p>Combines cold storage and a practical worktop in a footprint suited to busy preparation areas.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/Single-Door-UnderCounter-Beer-Chiller-Capacity-22l.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Doors', 'value' => '2'],
                    ['group_name' => 'Performance', 'label' => 'Temperature', 'value' => '2 to 8 C'],
                    ['group_name' => 'General', 'label' => 'Cooling', 'value' => 'Fan assisted'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
            [
                'category' => 'bs-chest-freezers',
                'brand' => 'trustcool',
                'name' => '4-Door Commercial Freezer',
                'slug' => 'demo-4-door-commercial-freezer',
                'sku' => 'TC-FRZ-04',
                'model' => 'CF-1400',
                'short_description' => 'Four-door stainless-steel freezer for high-volume frozen food storage.',
                'description' => '<p>Built for commercial kitchens and food production facilities that need organised, dependable frozen storage.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/4-Double-door-freezer.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Doors', 'value' => '4'],
                    ['group_name' => 'Performance', 'label' => 'Temperature', 'value' => '-15 to -5 C'],
                    ['group_name' => 'General', 'label' => 'Body Material', 'value' => 'Stainless steel'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
            [
                'category' => 'bs-juice-beverage-dispensers',
                'brand' => 'coolmaster',
                'name' => '18L Juice Dispenser Cooler',
                'slug' => 'demo-18l-juice-dispenser-cooler',
                'sku' => 'CM-JD-18',
                'model' => 'JD-18',
                'short_description' => 'Chilled beverage dispenser for restaurants, hotels, cafes and event service.',
                'description' => '<p>A simple, visible and easy-to-clean solution for serving chilled juice and other non-carbonated drinks.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/Juice-Dispenser-Cooler-Capacity-18l.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Capacity', 'value' => '18 litres'],
                    ['group_name' => 'General', 'label' => 'Tank', 'value' => 'Food-grade transparent bowl'],
                    ['group_name' => 'Performance', 'label' => 'Cooling', 'value' => 'Compressor cooling'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
            [
                'category' => 'bs-ice-cream-slush-machines',
                'brand' => 'coolmaster',
                'name' => '2-Tank Slush Machine',
                'slug' => 'demo-2-tank-slush-machine',
                'sku' => 'CM-SL-02',
                'model' => 'SLUSH-2X12',
                'short_description' => 'Dual-tank frozen beverage machine for cafes, food courts and entertainment venues.',
                'description' => '<p>Two independent tanks provide product variety while keeping frozen drinks visible and ready to serve.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/2-Tank-Slush-Machine.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Tanks', 'value' => '2'],
                    ['group_name' => 'General', 'label' => 'Capacity', 'value' => '2 x 12 litres'],
                    ['group_name' => 'Performance', 'label' => 'Control', 'value' => 'Independent tank control'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
            [
                'category' => 'bs-supermarket-equipment',
                'brand' => 'polartech',
                'name' => '1-Door Beef Freezer Display',
                'slug' => 'demo-1-door-beef-freezer-display',
                'sku' => 'PT-BFD-01',
                'model' => 'BFD-900',
                'short_description' => 'Glass-front frozen meat display designed for clear merchandising and stable storage.',
                'description' => '<p>A compact frozen display cabinet for butcher shops and supermarket meat sections.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/1-Door-Beef-Feezer-Display.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Doors', 'value' => '1 glass door'],
                    ['group_name' => 'Performance', 'label' => 'Temperature', 'value' => '-18 to -12 C'],
                    ['group_name' => 'General', 'label' => 'Defrost', 'value' => 'Automatic'],
                    ['group_name' => 'Electrical', 'label' => 'Lighting', 'value' => 'LED'],
                ],
            ],
            [
                'category' => 'bs-commercial-refrigerators',
                'brand' => 'trustcool',
                'name' => '3-Door Upright Refrigerator',
                'slug' => 'demo-3-door-upright-refrigerator',
                'sku' => 'TC-UR-03',
                'model' => 'UR-1800',
                'short_description' => 'High-capacity upright refrigerator for professional kitchens and central stores.',
                'description' => '<p>Three independently accessible sections help teams organise ingredients while maintaining stable chilled conditions.</p>',
                'thumbnail' => 'https://icecitybd.com/wp-content/uploads/2025/04/3-Big-Door-Refrigerator.jpg',
                'specifications' => [
                    ['group_name' => 'General', 'label' => 'Doors', 'value' => '3'],
                    ['group_name' => 'Performance', 'label' => 'Temperature', 'value' => '0 to 10 C'],
                    ['group_name' => 'General', 'label' => 'Body Material', 'value' => 'Stainless steel'],
                    ['group_name' => 'Electrical', 'label' => 'Voltage', 'value' => '220 V / 50 Hz'],
                ],
            ],
        ];
    }

    private function entries(): array
    {
        return [
            [
                'entry_type' => 'services',
                'title' => 'Cold Room Design & Installation',
                'slug' => 'demo-cold-room-design-installation',
                'short_description' => 'Site assessment, refrigeration design, insulated panels, installation and commissioning.',
                'content' => '<p>A complete cold-room service tailored to the required temperature, capacity, workflow and site conditions.</p>',
                'featured_image' => $this->assetUrl('cold-chain-solutions-banner.jpeg'),
                'is_featured' => true,
            ],
            [
                'entry_type' => 'services',
                'title' => 'Refrigeration Maintenance',
                'slug' => 'demo-refrigeration-maintenance',
                'short_description' => 'Preventive maintenance, diagnostics and repair for commercial refrigeration equipment.',
                'content' => '<p>Planned service helps reduce unexpected downtime, protect stored products and extend equipment life.</p>',
                'featured_image' => $this->assetUrl('customer-service-support.jpeg'),
                'is_featured' => true,
            ],
            [
                'entry_type' => 'services',
                'title' => 'Equipment Supply & Commissioning',
                'slug' => 'demo-equipment-supply-commissioning',
                'short_description' => 'Equipment selection, supply, placement, testing and operator handover.',
                'content' => '<p>Products are matched to the customer workflow, utility supply and expected operating load before commissioning.</p>',
                'featured_image' => $this->assetUrl('commercial-refrigeration-range.jpeg'),
            ],
            [
                'entry_type' => 'services',
                'title' => 'Cold Chain Consultation',
                'slug' => 'demo-cold-chain-consultation',
                'short_description' => 'Practical guidance for storage capacity, temperature control and energy-efficient operations.',
                'content' => '<p>Consultation covers facility planning, equipment selection, risk points and long-term maintenance strategy.</p>',
                'featured_image' => $this->assetUrl('trustcool-product-range.jpeg'),
            ],
            [
                'entry_type' => 'projects',
                'title' => 'Container Cold Storage for Seafood Export',
                'slug' => 'demo-container-cold-storage-seafood-export',
                'short_description' => 'A movable low-temperature container solution for seafood handling and export staging.',
                'content' => '<p>The project combined insulated storage, refrigeration controls and a workflow designed for rapid loading.</p>',
                'featured_image' => $this->assetUrl('cold-chain-solutions-banner.jpeg'),
                'started_at' => '2025-01-15',
                'completed_at' => '2025-03-20',
                'is_featured' => true,
            ],
            [
                'entry_type' => 'projects',
                'title' => 'Supermarket Display Refrigeration',
                'slug' => 'demo-supermarket-display-refrigeration',
                'short_description' => 'Glass-door display and frozen storage equipment for a modern grocery outlet.',
                'content' => '<p>Equipment placement was planned to improve product visibility, staff access and temperature consistency.</p>',
                'featured_image' => $this->assetUrl('cold-chain-solutions-hero.jpeg'),
                'started_at' => '2025-04-01',
                'completed_at' => '2025-05-12',
                'is_featured' => true,
            ],
            [
                'entry_type' => 'projects',
                'title' => 'Restaurant Kitchen Cooling Upgrade',
                'slug' => 'demo-restaurant-kitchen-cooling-upgrade',
                'short_description' => 'An undercounter and upright refrigeration upgrade for a busy restaurant kitchen.',
                'content' => '<p>The upgrade increased organised cold storage while preserving the existing preparation workflow.</p>',
                'featured_image' => $this->assetUrl('hero-commercial-kitchen.jpeg'),
                'started_at' => '2025-06-10',
                'completed_at' => '2025-07-05',
            ],
            [
                'entry_type' => 'clients',
                'title' => 'Ocean Harvest Foods',
                'slug' => 'demo-ocean-harvest-foods',
                'short_description' => 'Seafood processing and export partner.',
                'content' => null,
                'featured_image' => 'https://api.dicebear.com/9.x/shapes/svg?seed=Ocean%20Harvest%20Foods&backgroundColor=e8f7fb',
                'extra_data' => ['relationship' => 'Client', 'industry' => 'Food Processing'],
                'is_featured' => true,
            ],
            [
                'entry_type' => 'clients',
                'title' => 'Metro Fresh Mart',
                'slug' => 'demo-metro-fresh-mart',
                'short_description' => 'Retail refrigeration and display equipment client.',
                'content' => null,
                'featured_image' => 'https://api.dicebear.com/9.x/shapes/svg?seed=Metro%20Fresh%20Mart&backgroundColor=edf3fb',
                'extra_data' => ['relationship' => 'Client', 'industry' => 'Retail'],
                'is_featured' => true,
            ],
            [
                'entry_type' => 'clients',
                'title' => 'Grand Plaza Hotel',
                'slug' => 'demo-grand-plaza-hotel',
                'short_description' => 'Hospitality kitchen and ice equipment client.',
                'content' => null,
                'featured_image' => 'https://api.dicebear.com/9.x/shapes/svg?seed=Grand%20Plaza%20Hotel&backgroundColor=e8f7fb',
                'extra_data' => ['relationship' => 'Client', 'industry' => 'Hospitality'],
            ],
            [
                'entry_type' => 'clients',
                'title' => 'Polar Components',
                'slug' => 'demo-polar-components',
                'short_description' => 'Refrigeration components and technical support partner.',
                'content' => null,
                'featured_image' => 'https://api.dicebear.com/9.x/shapes/svg?seed=Polar%20Components&backgroundColor=edf3fb',
                'extra_data' => ['relationship' => 'Partner', 'industry' => 'Refrigeration'],
            ],
            [
                'entry_type' => 'clients',
                'title' => 'FreshLine Supermarket',
                'slug' => 'demo-freshline-supermarket',
                'short_description' => 'Supermarket display refrigeration and frozen storage client.',
                'content' => null,
                'featured_image' => 'https://api.dicebear.com/9.x/shapes/svg?seed=FreshLine%20Supermarket&backgroundColor=e8f7fb',
                'extra_data' => ['relationship' => 'Client', 'industry' => 'Retail'],
            ],
            [
                'entry_type' => 'clients',
                'title' => 'NorthBay Hospitality',
                'slug' => 'demo-northbay-hospitality',
                'short_description' => 'Commercial kitchen and hospitality refrigeration client.',
                'content' => null,
                'featured_image' => 'https://api.dicebear.com/9.x/shapes/svg?seed=NorthBay%20Hospitality&backgroundColor=edf3fb',
                'extra_data' => ['relationship' => 'Client', 'industry' => 'Hospitality'],
            ],
        ];
    }
}
