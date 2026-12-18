<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleInterfaceCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-interface {name} {module} {--force}';

    protected $description = 'Create an interface inside a module.';

    protected string $folder = 'Contracts';

    protected string $namespaceSegment = 'Contracts';

    protected string $kind = 'interface';
}
