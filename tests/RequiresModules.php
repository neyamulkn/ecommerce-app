<?php

namespace Tests;

use Attribute;

/**
 * Marks a test class that needs optional modules (folders under Modules/). Without them the class is skipped
 * instead of failing, so a site built without e.g. Ecommerce still gets a clean test run.
 */
#[Attribute(Attribute::TARGET_CLASS)]
final class RequiresModules
{
    /** @var list<string> */
    public readonly array $modules;

    public function __construct(string ...$modules)
    {
        $this->modules = array_values($modules);
    }
}
