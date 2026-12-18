<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleJobMiddlewareCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-job-middleware {name} {module} {--force}';

    protected $description = 'Create a queued job middleware inside a module.';

    protected string $folder = 'Jobs/Middleware';

    protected string $namespaceSegment = 'Jobs\\Middleware';

    protected string $kind = 'job-middleware';
}
