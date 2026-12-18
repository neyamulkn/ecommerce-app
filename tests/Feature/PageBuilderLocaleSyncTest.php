<?php

namespace Tests\Feature;

use App\Models\Language;
use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Services\Builder\PageBuilderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PageBuilderLocaleSyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_structure_sync_works_from_any_locale_and_preserves_target_content(): void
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

        $page = Page::query()->create([
            'name' => 'About',
            'slug' => 'about',
            'display_type' => 'builder',
        ]);

        PageBuilderContent::query()->create([
            'page_id' => $page->id,
            'locale' => 'en',
            'widget_type' => 'SectionLayout',
            'content' => $this->content('English heading'),
            'settings' => [],
            'sort_order' => 0,
        ]);
        PageBuilderContent::query()->create([
            'page_id' => $page->id,
            'locale' => 'bd',
            'widget_type' => 'SectionLayout',
            'content' => $this->content('বাংলা শিরোনাম'),
            'settings' => [],
            'sort_order' => 0,
        ]);

        $banglaSection = [
            'id' => 'bangla-section-record',
            'widget_type' => 'SectionLayout',
            'content' => $this->content('বাংলা শিরোনাম'),
            'settings' => ['padding' => 40],
            'sort_order' => 0,
        ];
        $banglaSection['content']['columns'][0]['widgets'][] = [
            'id' => 'widget-button',
            'type' => 'Button',
            'content' => ['label' => 'আবেদন করুন'],
            'settings' => [],
        ];

        app(PageBuilderService::class)->save(
            $page->id,
            'bd',
            [$banglaSection],
            'structure_only',
            null
        );

        $englishSections = PageBuilderContent::query()
            ->where('page_id', $page->id)
            ->where('locale', 'en')
            ->orderBy('sort_order')
            ->get();

        $this->assertCount(
            2,
            $englishSections[0]->content['columns'][0]['widgets']
        );
        $this->assertSame(
            'English heading',
            $englishSections[0]->content['columns'][0]['widgets'][0]['content']['heading']
        );

        array_pop($banglaSection['content']['columns'][0]['widgets']);
        app(PageBuilderService::class)->save(
            $page->id,
            'bd',
            [$banglaSection],
            'none'
        );

        $this->assertCount(
            2,
            PageBuilderContent::query()
                ->where('page_id', $page->id)
                ->where('locale', 'en')
                ->firstOrFail()
                ->content['columns'][0]['widgets']
        );
        $this->assertCount(
            1,
            PageBuilderContent::query()
                ->where('page_id', $page->id)
                ->where('locale', 'bd')
                ->firstOrFail()
                ->content['columns'][0]['widgets']
        );
    }

    private function content(string $heading): array
    {
        return [
            'layout' => [
                'columns' => 1,
                'width' => '100%',
                'gap' => 20,
                'align' => 'center',
            ],
            'columns' => [[
                'id' => 'column-main',
                'width' => '1fr',
                'settings' => [],
                'widgets' => [[
                    'id' => 'widget-heading',
                    'type' => 'Heading',
                    'content' => ['heading' => $heading],
                    'settings' => [],
                ]],
            ]],
        ];
    }
}
