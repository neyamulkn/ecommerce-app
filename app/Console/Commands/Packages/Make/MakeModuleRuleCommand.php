<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleRuleCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-rule {name} {module} {--force}';

    protected $description = 'Create a validation rule inside a module.';

    protected string $folder = 'Rules';

    protected string $namespaceSegment = 'Rules';

    protected string $kind = 'rule';
}
