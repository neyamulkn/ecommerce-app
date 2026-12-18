<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleObserverCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-observer {name} {module} {--force}';

    protected $description = 'Create an observer inside a module.';

    protected string $folder = 'Observers';

    protected string $namespaceSegment = 'Observers';

    protected string $suffix = 'Observer';

    protected string $kind = 'observer';
}
