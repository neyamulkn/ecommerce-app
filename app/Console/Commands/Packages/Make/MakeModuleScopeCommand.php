<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleScopeCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-scope {name} {module} {--force}';

    protected $description = 'Create an Eloquent scope inside a module.';

    protected string $folder = 'Scopes';

    protected string $namespaceSegment = 'Scopes';

    protected string $kind = 'scope';
}
