<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleFactoryCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-factory {name} {module} {--force}';

    protected $description = 'Create a factory inside a module.';

    protected string $folder = 'Database/Factories';

    protected string $namespaceSegment = 'Database\\Factories';

    protected string $suffix = 'Factory';

    protected string $kind = 'factory';
}
