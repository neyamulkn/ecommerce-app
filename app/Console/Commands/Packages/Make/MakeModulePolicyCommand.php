<?php

namespace App\Console\Commands\Packages\Make;

class MakeModulePolicyCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-policy {name} {module} {--force}';

    protected $description = 'Create a policy inside a module.';

    protected string $folder = 'Policies';

    protected string $namespaceSegment = 'Policies';

    protected string $suffix = 'Policy';

    protected string $kind = 'policy';
}
