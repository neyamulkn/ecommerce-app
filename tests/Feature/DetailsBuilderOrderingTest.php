<?php

namespace Tests\Feature;

use App\Models\BuilderTemplate;
use App\Models\BuilderTemplateSection;
use App\Services\Builder\DetailsBuilderService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DetailsBuilderOrderingTest extends TestCase
{
    use RefreshDatabase;

    public function test_package_sections_are_inserted_without_changing_global_order_for_other_packages(): void
    {
        $template = BuilderTemplate::query()->create([
            'name' => 'Ordering Test',
            'module' => 'Test',
            'context' => 'ordering-test',
            'locale' => 'en',
            'status' => 'active',
            'is_system' => false,
        ]);

        foreach (['global-a', 'global-b', 'global-c'] as $index => $id) {
            $template->sections()->create([
                'scope_type' => BuilderTemplateSection::SCOPE_TEMPLATE,
                'section_key' => $id,
                'published_data' => ['id' => $id],
                'published_sort_order' => $index,
            ]);
        }

        $entity = new class extends Model
        {
            protected $guarded = [];
        };
        $entity->setAttribute($entity->getKeyName(), 101);
        $entity->exists = true;

        $service = app(DetailsBuilderService::class);
        $initial = $service->editEntity($template, $entity, 'ordering-test')['sections'];
        $initial[1]['title'] = 'Edited for this package';

        $saved = $service->saveEntity(
            $template,
            $entity,
            'ordering-test',
            [$initial[1], ['id' => 'package-x'], $initial[0], $initial[2]],
            null
        );

        $this->assertSame(
            ['global-b', 'package-x', 'global-a', 'global-c'],
            array_column($saved['sections'], 'id')
        );

        $packageLayout = $service->publishedLayout(
            'Test',
            'ordering-test',
            'ordering-test',
            101,
            'en'
        );
        $otherPackageLayout = $service->publishedLayout(
            'Test',
            'ordering-test',
            'ordering-test',
            202,
            'en'
        );

        $this->assertSame(
            ['global-b', 'package-x', 'global-a', 'global-c'],
            array_column($packageLayout['sections'], 'id')
        );
        $this->assertSame(
            ['global-a', 'global-b', 'global-c'],
            array_column($otherPackageLayout['sections'], 'id')
        );
        $this->assertSame('Edited for this package', $packageLayout['sections'][0]['title']);
        $this->assertArrayNotHasKey('title', $otherPackageLayout['sections'][1]);

        $withoutGlobalA = array_values(array_filter(
            $service->editEntity($template, $entity, 'ordering-test')['sections'],
            fn (array $section): bool => $section['id'] !== 'global-a'
        ));

        $service->saveEntity($template, $entity, 'ordering-test', $withoutGlobalA, null);

        $this->assertSame(
            ['global-a', 'global-b', 'global-c'],
            array_column(
                $service->publishedLayout('Test', 'ordering-test', 'ordering-test', 202, 'en')['sections'],
                'id'
            )
        );
    }
}
