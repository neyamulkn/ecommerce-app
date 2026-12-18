<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleListenerCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-listener {name} {module} {--force}';

    protected $description = 'Create a listener inside a module.';

    protected string $folder = 'Listeners';

    protected string $namespaceSegment = 'Listeners';

    protected string $kind = 'listener';
}
