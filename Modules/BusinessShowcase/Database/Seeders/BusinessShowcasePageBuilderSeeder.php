<?php

namespace Modules\BusinessShowcase\Database\Seeders;

use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Models\PageTranslation;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Builder\PageBuilderService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\BusinessShowcase\Support\BusinessShowcasePageBuilderDefaults;

class BusinessShowcasePageBuilderSeeder extends Seeder
{
    public function run(): void
    {
        foreach (BusinessShowcasePageBuilderDefaults::definitions() as $definition) {
            $this->seedPage($definition);
        }

        BuilderBlockRegistryService::clearCache();
    }

    /** @param array<string, mixed> $definition */
    private function seedPage(array $definition): void
    {
        DB::transaction(function () use ($definition): void {
            $page = Page::query()->firstOrCreate(
                ['slug' => $definition['slug']],
                [
                    'name' => $definition['name'],
                    'type' => $definition['type'],
                    'display_type' => 'builder',
                    'template' => 'default',
                    'published_at' => now(),
                    'status' => 1,
                ],
            );
            $storedSections = PageBuilderContent::query()
                ->where('page_id', $page->id)
                ->where('locale', 'en')
                ->get(['content']);
            $storedVersion = $this->seedVersion($storedSections);

            if ($storedVersion >= BusinessShowcasePageBuilderDefaults::PAGE_VERSION) {
                return;
            }

            // Existing unversioned pages belong to the admin or another module.
            if ($storedSections->isNotEmpty() && $storedVersion === 0) {
                return;
            }

            app(PageBuilderService::class)->save($page->id, 'en', $definition['sections'], 'none');
            PageTranslation::query()->updateOrCreate(
                ['page_id' => $page->id, 'locale' => 'en'],
                [
                    'title' => $definition['name'],
                    'meta_title' => $definition['meta_title'],
                    'meta_description' => $definition['meta_description'],
                ],
            );

            $page->forceFill([
                'name' => $definition['name'],
                'type' => $definition['type'],
                'display_type' => 'builder',
                'template' => 'default',
                'published_at' => now(),
                'status' => 1,
            ])->save();
        });
    }

    /** @param Collection<int, PageBuilderContent> $sections */
    private function seedVersion(Collection $sections): int
    {
        return (int) $sections->max(fn (PageBuilderContent $section): int => (int) (
            $section->content['_business_showcase_page_version'] ?? 0
        ));
    }
}
