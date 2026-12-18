<?php

namespace Tests\Feature;

use App\Services\Theme\ThemeRegistryService;
use App\Services\Theme\ThemeStyleService;
use Mockery;
use Tests\TestCase;

/** The CSS that puts the saved brand settings on the website. */
class ThemeStyleCssTest extends TestCase
{
    private function service(array $scopes = [], array $variables = [], array $defaults = []): ThemeStyleService
    {
        $themes = Mockery::mock(ThemeRegistryService::class);
        $themes->shouldReceive('styleScopes')->andReturn($scopes);
        $themes->shouldReceive('styleVariables')->andReturn($variables);
        $themes->shouldReceive('styleDefaults')->andReturn($defaults);
        $themes->shouldReceive('styleShades')->andReturn([]);

        return new ThemeStyleService($themes);
    }

    private function css(array $settings, array $scopes = [], array $variables = [], array $defaults = []): string
    {
        return $this->service($scopes, $variables, $defaults)->css($settings);
    }

    public function test_nothing_is_emitted_until_something_is_saved(): void
    {
        $this->assertSame('', $this->css([]));
    }

    public function test_a_theme_that_declares_its_colors_on_its_own_class_is_overridden_there_too(): void
    {
        $css = $this->css(['primary_color' => '#047857'], ['.atlastrip-theme', '.customer-portal'], ['primary_color' => ['--primary-color1', '--primary-color1-opc']]);

        $this->assertStringStartsWith('html:root,html .atlastrip-theme,html .customer-portal{', $css);
        $this->assertStringContainsString('--primary-color1:#047857;', $css);
        $this->assertStringContainsString('--primary-color1-opc:4, 120, 87;', $css);
    }

    public function test_a_bad_scope_never_reaches_the_page(): void
    {
        $css = $this->css(['primary_color' => '#047857'], ['.fine', 'body{display:none}']);

        $this->assertStringStartsWith('html:root,html .fine{', $css);
        $this->assertStringNotContainsString('display:none', $css);
    }

    public function test_buttons_follow_primary_with_readable_text(): void
    {
        $dark = $this->css(['primary_color' => '#047857']);
        $this->assertStringContainsString('--button-bg:#047857;', $dark);
        $this->assertStringContainsString('--button-text:#ffffff;', $dark);
        $this->assertStringContainsString('--button-outline:#047857;', $dark);
        $this->assertStringContainsString('--on-primary-color:#ffffff;', $dark);
        $this->assertStringContainsString('--theme-primary:#047857;', $dark);
        $this->assertStringContainsString('--color-blue-600:#047857;', $dark);

        $light = $this->css(['primary_color' => '#facc15']);
        $this->assertStringContainsString('--button-text:#111827;', $light);
        $this->assertStringContainsString('--on-primary-color:#111827;', $light);
    }

    public function test_button_overrides_win_over_primary(): void
    {
        $css = $this->css([
            'primary_color' => '#047857',
            'button_background_color' => '#BE123C',
            'button_text_color' => '#FFFFFF',
            'secondary_button_color' => '#1E293B',
        ]);

        $this->assertStringContainsString('--button-bg:#be123c;', $css);
        $this->assertStringContainsString('--button-text:#ffffff;', $css);
        $this->assertStringContainsString('--button-outline:#1e293b;', $css);
    }

    public function test_saving_the_themes_own_colors_changes_nothing(): void
    {
        $defaults = ['primary_color' => '#0067EE', 'text_color' => '#404040', 'background_color' => '#FFFFFF', 'corner_style' => 'soft'];

        $this->assertSame('', $this->css([...$defaults, 'primary_color' => '#0067ee', 'button_background_color' => null], ['.t'], ['primary_color' => ['--primary-color1']], $defaults));
    }

    public function test_one_button_override_on_the_themes_own_primary_changes_only_that_button(): void
    {
        $css = $this->css(['primary_color' => '#0067EE', 'secondary_button_color' => '#1E293B'], [], [], ['primary_color' => '#0067EE']);

        $this->assertSame('html:root{--button-outline:#1e293b;}', $css);
    }

    public function test_builder_content_in_the_themes_own_blue_follows_primary(): void
    {
        $sections = [['settings' => ['color' => '#0067ee', 'shadow' => 'rgba(0, 103, 238, 0.2)', 'other' => '#BE123C']]];
        $service = $this->service(defaults: ['primary_color' => '#0067EE']);

        $this->assertSame($sections, $service->recolorBuilderContent($sections, ['primary_color' => '#0067EE']));
        $this->assertSame($sections, $service->recolorBuilderContent($sections, []));
        $this->assertSame(
            [['settings' => ['color' => '#047857', 'shadow' => 'rgba(4, 120, 87, 0.2)', 'other' => '#BE123C']]],
            $service->recolorBuilderContent($sections, ['primary_color' => '#047857'])
        );
    }

    public function test_the_themes_lighter_blues_become_shades_of_primary(): void
    {
        $themes = Mockery::mock(ThemeRegistryService::class);
        $themes->shouldReceive('styleDefaults')->andReturn(['primary_color' => '#0067EE']);
        $themes->shouldReceive('styleShades')->andReturn(['#E5F0FD' => 0.1, '#007BFF' => 1]);

        $this->assertSame(
            [['icon' => '#047857', 'iconBackground' => '#e6f2ee', 'title' => '#050505']],
            (new ThemeStyleService($themes))->recolorBuilderContent(
                [['icon' => '#007BFF', 'iconBackground' => '#E5F0FD', 'title' => '#050505']],
                ['primary_color' => '#047857']
            )
        );
    }

    public function test_the_builder_is_offered_the_saved_colors_and_the_themes_own_as_fallback(): void
    {
        $service = $this->service(defaults: ['primary_color' => '#0067EE', 'text_color' => '#404040', 'background_color' => '#FFFFFF']);

        $this->assertSame([
            ['key' => 'primary', 'label' => 'Primary', 'value' => '#047857', 'fallback' => '#0067ee'],
            ['key' => 'text', 'label' => 'Text', 'value' => '#404040', 'fallback' => '#404040'],
            ['key' => 'background', 'label' => 'Background', 'value' => '#ffffff', 'fallback' => '#ffffff'],
        ], $service->brandColors(['primary_color' => '#047857']));
    }

    public function test_every_theme_color_the_builder_links_to_is_emitted_when_changed(): void
    {
        $defaults = ['primary_color' => '#0067EE', 'text_color' => '#404040', 'background_color' => '#FFFFFF'];
        $css = $this->css(['primary_color' => '#047857', 'text_color' => '#111111', 'background_color' => '#F5F5F5'], defaults: $defaults);

        $this->assertStringContainsString('--brand-primary:#047857;', $css);
        $this->assertStringContainsString('--brand-text:#111111;', $css);
        $this->assertStringContainsString('--brand-background:#f5f5f5;', $css);
    }

    public function test_a_custom_color_stays_and_a_linked_color_stays_linked_when_primary_changes(): void
    {
        $service = $this->service(defaults: ['primary_color' => '#0067EE']);

        [$section] = $service->recolorBuilderContent(
            [['custom' => '#BE123C', 'linked' => 'var(--brand-primary, #0067ee)']],
            ['primary_color' => '#047857']
        );

        $this->assertSame('#BE123C', $section['custom']);
        $this->assertStringStartsWith('var(--brand-primary,', $section['linked']);
    }

    public function test_corner_style_shapes_buttons(): void
    {
        $this->assertStringContainsString('--button-radius:0.125rem;', $this->css(['corner_style' => 'sharp']));
    }
}
