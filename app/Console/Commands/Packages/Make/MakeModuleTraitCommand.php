<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleTraitCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-trait {name} {module} {--force}';

    protected $description = 'Create a trait inside a module.';

    protected string $folder = 'Traits';

    protected string $namespaceSegment = 'Traits';

    protected string $kind = 'trait';
}
