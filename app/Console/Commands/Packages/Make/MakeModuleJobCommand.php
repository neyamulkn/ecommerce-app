<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleJobCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-job {name} {module} {--force}';

    protected $description = 'Create a queued job inside a module.';

    protected string $folder = 'Jobs';

    protected string $namespaceSegment = 'Jobs';

    protected string $kind = 'job';
}
