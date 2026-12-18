<?php

namespace Tests\Feature;

use App\Models\BuilderTemplate;
use App\Models\Scopes\ActiveThemeScope;
use App\Services\Builder\DetailsBuilderService;
use App\Services\Theme\ActiveTheme;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * A module's default details template is the base theme's fallback. Installing the module while a theme is active
 * must not take that theme's place, or the theme's own template is never imported.
 */
class ModuleDetailsTemplateThemeTest extends TestCase
{
    use RefreshDatabase;

    private const CONTEXT = 'product-details';

    public function test_a_module_seeds_its_template_into_the_base_theme_and_the_active_theme_can_still_add_its_own(): void
    {
        ActiveTheme::using('Gofly', fn () => $this->seedModuleTemplate());

        $themes = BuilderTemplate::query()->withoutGlobalScope(ActiveThemeScope::class)
            ->where('context', self::CONTEXT)->pluck('theme')->all();
        $this->assertSame([ActiveTheme::BASE], $themes);

        // The theme's own template is still "missing" for Gofly, so activating it imports the designed layout.
        ActiveTheme::using('Gofly', function (): void {
            $this->assertFalse(BuilderTemplate::query()->where('context', self::CONTEXT)->exists());

            $template = app(DetailsBuilderService::class)->ensureTemplate('Product', self::CONTEXT, 'en', 'Product Details Template', [[
                'id' => 'gofly-product-details-hero', 'type' => 'SectionLayout', 'columns' => [],
            ]]);
            $this->assertSame('Gofly', $template->theme);
        });

        // Seeding again (module update) leaves the theme's template alone.
        ActiveTheme::using('Gofly', fn () => $this->seedModuleTemplate());
        $this->assertEqualsCanonicalizing(['Gofly', ActiveTheme::BASE], BuilderTemplate::query()
            ->withoutGlobalScope(ActiveThemeScope::class)->where('context', self::CONTEXT)->pluck('theme')->all());
    }

    /** What a module's details-template seeder does: write its default into the base theme. */
    private function seedModuleTemplate(): void
    {
        $templates = app(DetailsBuilderService::class);
        $templates->ensureTemplate('Product', self::CONTEXT, 'en', 'Product Details Template', [[
            'id' => 'product-details-hero', 'type' => 'SectionLayout', 'columns' => [],
        ]], theme: ActiveTheme::BASE);
        $templates->invalidatePublishedTemplateCache(self::CONTEXT);
    }
}
