<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleServiceCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-service {name} {module} {--force}';

    protected $description = 'Create a service class inside a module.';

    protected string $folder = 'Services';

    protected string $namespaceSegment = 'Services';

    protected string $suffix = 'Service';
}
