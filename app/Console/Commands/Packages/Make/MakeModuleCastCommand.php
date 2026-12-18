<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleCastCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-cast {name} {module} {--force}';

    protected $description = 'Create an Eloquent cast inside a module.';

    protected string $folder = 'Casts';

    protected string $namespaceSegment = 'Casts';

    protected string $kind = 'cast';
}
