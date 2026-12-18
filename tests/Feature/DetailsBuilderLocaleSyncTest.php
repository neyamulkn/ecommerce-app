<?php

namespace Tests\Feature;

use App\Models\BuilderTemplate;
use App\Models\BuilderTemplateSection;
use App\Models\Language;
use App\Services\Builder\DetailsBuilderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DetailsBuilderLocaleSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_locale_clones_content_and_structure_changes_preserve_localized_content(): void
    {
        Language::query()->create([
            'code' => 'en',
            'label' => 'English',
            'status' => true,
            'is_default' => true,
        ]);
        Language::query()->create([
            'code' => 'bd',
            'label' => 'Bangla',
            'status' => true,
        ]);

        $english = BuilderTemplate::query()->create([
            'name' => 'Visa Details',
            'module' => 'Visa',
            'context' => 'visa-details-sync-test',
            'locale' => 'en',
            'status' => 'active',
            'is_system' => true,
            'published_at' => now(),
        ]);
        $english->sections()->create([
            'scope_type' => BuilderTemplateSection::SCOPE_TEMPLATE,
            'section_key' => 'hero-section',
            'published_data' => $this->section('English heading'),
            'published_sort_order' => 0,
            'published_at' => now(),
        ]);

        $service = app(DetailsBuilderService::class);
        $bangla = $service->templateForLocale($english, 'bd');
        $banglaSections = $service->editTemplate($bangla)['sections'];

        $this->assertSame(
            'English heading',
            $banglaSections[0]['columns'][0]['widgets'][0]['content']['heading']
        );

        $banglaSections[0]['columns'][0]['widgets'][0]['content']['heading'] = 'বাংলা শিরোনাম';
        $banglaSections[0]['columns'][0]['widgets'][] = [
            'id' => 'widget-button',
            'type' => 'Button',
            'content' => ['label' => 'আবেদন করুন'],
            'settings' => ['align' => 'center'],
        ];
        Language::query()->create([
            'code' => 'fr',
            'label' => 'French',
            'status' => true,
        ]);

        $service->saveTemplate(
            $bangla,
            $banglaSections,
            null,
            'structure_only'
        );

        $englishSections = $service->editTemplate($english->refresh())['sections'];

        $this->assertCount(2, $englishSections[0]['columns'][0]['widgets']);
        $this->assertSame(
            'English heading',
            $englishSections[0]['columns'][0]['widgets'][0]['content']['heading']
        );
        $this->assertSame(
            'বাংলা শিরোনাম',
            $service->editTemplate($bangla->refresh())['sections'][0]['columns'][0]['widgets'][0]['content']['heading']
        );

        $french = BuilderTemplate::query()
            ->where('context', 'visa-details-sync-test')
            ->where('locale', 'fr')
            ->firstOrFail();
        $this->assertSame(
            'English heading',
            $service->editTemplate($french)['sections'][0]['columns'][0]['widgets'][0]['content']['heading']
        );

        $banglaOnly = $service->editTemplate($bangla->refresh())['sections'];
        array_pop($banglaOnly[0]['columns'][0]['widgets']);
        $service->saveTemplate($bangla, $banglaOnly, null, 'none');

        $this->assertCount(
            2,
            $service->editTemplate($english->refresh())['sections'][0]['columns'][0]['widgets']
        );
        $this->assertCount(
            1,
            $service->editTemplate($bangla->refresh())['sections'][0]['columns'][0]['widgets']
        );
    }

    public function test_public_layout_falls_back_to_default_locale(): void
    {
        $template = BuilderTemplate::query()->create([
            'name' => 'Visa Details',
            'module' => 'Visa',
            'context' => 'visa-details-fallback-test',
            'locale' => 'en',
            'status' => 'active',
            'is_system' => true,
            'published_at' => now(),
        ]);
        $template->sections()->create([
            'scope_type' => BuilderTemplateSection::SCOPE_TEMPLATE,
            'section_key' => 'hero-section',
            'published_data' => $this->section('English heading'),
            'published_sort_order' => 0,
            'published_at' => now(),
        ]);

        $layout = app(DetailsBuilderService::class)->publishedLayout(
            'Visa',
            'visa-details-fallback-test',
            'visa',
            101,
            'bd'
        );

        $this->assertSame('bd', $layout['locale']);
        $this->assertSame('en', $layout['used_locale']);
        $this->assertSame(
            'English heading',
            $layout['sections'][0]['columns'][0]['widgets'][0]['content']['heading']
        );
    }

    public function test_direct_save_rotates_public_layout_cache(): void
    {
        $template = BuilderTemplate::query()->create([
            'name' => 'Footer',
            'module' => 'Core',
            'context' => 'direct-save-cache-test',
            'locale' => 'en',
            'status' => 'active',
            'is_system' => true,
        ]);
        $template->sections()->create([
            'scope_type' => BuilderTemplateSection::SCOPE_TEMPLATE,
            'section_key' => 'hero-section',
            'published_data' => $this->section('Before save'),
            'published_sort_order' => 0,
        ]);

        $service = app(DetailsBuilderService::class);
        $this->assertSame(
            'Before save',
            $service->publishedTemplateLayout('direct-save-cache-test', 'en')['sections'][0]['columns'][0]['widgets'][0]['content']['heading']
        );

        $sections = $service->editTemplate($template)['sections'];
        $sections[0]['columns'][0]['widgets'][0]['content']['heading'] = 'After save';
        $service->saveTemplate($template, $sections, null, 'none');

        $this->assertSame(
            'After save',
            $service->publishedTemplateLayout('direct-save-cache-test', 'en')['sections'][0]['columns'][0]['widgets'][0]['content']['heading']
        );
    }

    private function section(string $heading): array
    {
        return [
            'id' => 'hero-section',
            'layout' => [
                'columns' => 1,
                'width' => '100%',
                'gap' => 20,
                'align' => 'center',
            ],
            'settings' => ['background' => '#ffffff'],
            'columns' => [[
                'id' => 'column-main',
                'width' => '1fr',
                'settings' => [],
                'widgets' => [[
                    'id' => 'widget-heading',
                    'type' => 'Heading',
                    'content' => ['heading' => $heading],
                    'settings' => ['align' => 'center'],
                ]],
            ]],
        ];
    }
}
