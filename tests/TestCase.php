<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use ReflectionClass;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        $this->skipWithoutRequiredModules();

        parent::setUp();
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
