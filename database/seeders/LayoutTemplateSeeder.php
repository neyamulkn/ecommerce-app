<?php

namespace Database\Seeders;

use App\Models\Menu;
use App\Models\MenuItem;
use App\Services\Builder\DetailsBuilderService;
use App\Support\Builder\LayoutTemplateDefaults;
use Illuminate\Database\Seeder;

class LayoutTemplateSeeder extends Seeder
{
    public function run(): void
    {
        $templates = app(DetailsBuilderService::class);
        $locale = defaultLang();
        $menus = $this->resolveMenus();

        $this->ensureFreshTemplate($templates, $locale, 'site-footer', 'Site Footer', LayoutTemplateDefaults::footer($menus));
        $templates->invalidatePublishedTemplateCache('site-footer');
    }

    private function ensureFreshTemplate(
        DetailsBuilderService $templates,
        string $locale,
        string $context,
        string $name,
        array $sections
    ): void {
        $template = $templates->ensureTemplate('core', $context, $locale, $name, $sections);
        $storedVersion = (int) $template->sections()
            ->get(['published_data'])
            ->max(fn ($row): int => (int) ($row->published_data['_layout_template_version'] ?? 0));

        if ($storedVersion >= LayoutTemplateDefaults::VERSION) {
            return;
        }

        // Never replace a custom template that was not created from the
        // versioned core defaults. Versioned defaults can upgrade safely.
        if ($template->published_at !== null && $storedVersion === 0) {
            return;
        }

        $template->sections()->forceDelete();
        $templates->ensureTemplate('core', $context, $locale, $name, $sections);
    }

    /** @return array<string, int> */
    private function resolveMenus(): array
    {
        $this->ensureDefaultMenu('Quick Links', [
            ['Home', '/'],
            ['About Us', '/about-us'],
            ['Shop', '/products'],
            ['Track Order', '/account/orders'],
            ['Blog', '/blog'],
            ['Contact Us', '/contact'],
        ], 20);
        $this->ensureDefaultMenu('Customer Service', [
            ['Track Your Order', '/account/orders'],
            ['My Account', '/account'],
            ['Wishlist', '/account/wishlist'],
            ['Shopping Cart', '/cart'],
            ['Contact Support', '/contact'],
        ], 30);
        $this->ensureDefaultMenu('Shop by Category', [
            ['All Products', '/products'],
            ['New Arrivals', '/products'],
            ['Best Sellers', '/products'],
            ['Electronics', '/products'],
            ['Fashion', '/products'],
            ['Home & Living', '/products'],
        ], 40);
        $this->ensureDefaultMenu('Legal', [
            ['Privacy Policy', '/privacy-policy'],
            ['Terms & Conditions', '/terms-conditions'],
        ], 50);

        $menus = Menu::query()->orderBy('sort_order')->orderBy('id')->get(['id', 'title']);
        $find = static function (array $keywords) use ($menus): ?int {
            $menu = $menus->first(function (Menu $menu) use ($keywords): bool {
                $title = strtolower(trim($menu->title));

                return collect($keywords)->contains(fn (string $keyword): bool => str_contains($title, $keyword));
            });

            return $menu?->id;
        };

        return array_filter([
            'primary' => $find(['main', 'primary', 'header']) ?? $menus->first()?->id,
            'quick' => $find(['quick', 'footer']),
            'services' => $find(['service']),
            'destinations' => $find(['destination', 'country', 'categor']),
            'legal' => $find(['legal', 'policy']),
        ]);
    }

    /** @param array<int, array{0: string, 1: string}> $items */
    private function ensureDefaultMenu(string $title, array $items, int $sortOrder): Menu
    {
        $menu = Menu::query()->firstOrCreate(
            ['title' => $title],
            ['sort_order' => $sortOrder]
        );

        if ($menu->items()->exists()) {
            return $menu;
        }

        foreach ($items as $index => [$itemTitle, $url]) {
            MenuItem::query()->create([
                'menu_id' => $menu->id,
                'title' => $itemTitle,
                'type' => 'custom',
                'url' => $url,
                'depth' => 0,
                'sort_order' => $index,
                'mega' => false,
            ]);
        }

        return $menu;
    }
}
