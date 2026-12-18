<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleProviderCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-provider {name} {module} {--force}';

    protected $description = 'Create a service provider inside a module.';

    protected string $folder = 'Providers';

    protected string $namespaceSegment = 'Providers';

    protected string $suffix = 'ServiceProvider';

    protected string $kind = 'provider';
}
