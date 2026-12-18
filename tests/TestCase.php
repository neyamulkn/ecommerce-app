<?php

namespace Tests;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use ReflectionClass;
use ReflectionProperty;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        $this->skipWithoutRequiredModules();
        $this->forgetModelColumnCache();

        parent::setUp();
    }

    /**
     * Eloquent remembers each guarded model's table columns in a static for the whole PHP process. Tests migrate
     * module tables per class (e.g. MultiVendor adds ecommerce_products.seller_id), so a list remembered by an
     * earlier test would silently drop columns added later. Start every test with a clean list.
     */
    private function forgetModelColumnCache(): void
    {
        (new ReflectionProperty(Model::class, 'guardableColumns'))->setValue(null, []);
    }

    private function skipWithoutRequiredModules(): void
    {
        foreach ((new ReflectionClass($this))->getAttributes(RequiresModules::class) as $attribute) {
            $missing = array_filter(
                $attribute->newInstance()->modules,
                fn (string $module): bool => ! is_dir(dirname(__DIR__).'/Modules/'.$module),
            );

            if ($missing !== []) {
                $this->markTestSkipped('Needs the '.implode(', ', $missing).' module'.(count($missing) > 1 ? 's' : '').'.');
            }
        }
    }
}
