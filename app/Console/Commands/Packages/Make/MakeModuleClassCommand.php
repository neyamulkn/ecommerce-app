<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleClassCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-class {name} {module} {--force}';

    protected $description = 'Create a plain PHP class inside a module.';

    protected string $folder = 'Support';

    protected string $namespaceSegment = 'Support';
}
