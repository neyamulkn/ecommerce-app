<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleRepositoryCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-repository {name} {module} {--force}';

    protected $description = 'Create a repository inside a module.';

    protected string $folder = 'Repositories';

    protected string $namespaceSegment = 'Repositories';

    protected string $suffix = 'Repository';
}
