<?php

namespace Modules\BusinessShowcase\Database\Seeders;

use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Builder\PageBuilderService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\BusinessShowcase\Support\BusinessShowcasePageBuilderDefaults;

class BusinessShowcaseHomepageSeeder extends Seeder
{
    public function run(): void
    {
        $home = Page::query()->firstOrCreate(
            ['slug' => 'home'],
            [
                'name' => 'Home',
                'type' => 'home',
                'display_type' => 'builder',
                'is_home' => true,
                'status' => 1,
            ],
        );
        $existing = PageBuilderContent::query()
            ->where('page_id', $home->id)
            ->orderBy('locale')
            ->orderBy('sort_order')
            ->get();
        $storedVersion = $this->seedVersion($existing);

        if ($storedVersion >= BusinessShowcasePageBuilderDefaults::HOME_VERSION) {
            return;
        }

        // Never replace a homepage created by another module or customized by an admin.
        if ($existing->isNotEmpty() && $storedVersion === 0) {
            return;
        }

        DB::transaction(function () use ($home): void {
            Page::query()->whereKeyNot($home->id)->where('is_home', true)->update(['is_home' => false]);

            app(PageBuilderService::class)->save(
                $home->id,
                'en',
                BusinessShowcasePageBuilderDefaults::homeSections(),
                'none',
            );

            $home->forceFill([
                'name' => $home->name ?: 'Home',
                'type' => 'home',
                'display_type' => 'builder',
                'is_home' => true,
                'status' => 1,
                'published_at' => now(),
            ])->save();
        });

        BuilderBlockRegistryService::clearCache();
    }

    /** @param Collection<int, PageBuilderContent> $sections */
    private function seedVersion(Collection $sections): int
    {
        return (int) $sections->max(fn (PageBuilderContent $section): int => (int) (
            $section->content['_business_showcase_home_version'] ?? 0
        ));
    }
}
