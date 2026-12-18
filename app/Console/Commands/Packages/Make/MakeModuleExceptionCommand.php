<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleExceptionCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-exception {name} {module} {--force}';

    protected $description = 'Create an exception inside a module.';

    protected string $folder = 'Exceptions';

    protected string $namespaceSegment = 'Exceptions';

    protected string $suffix = 'Exception';

    protected string $kind = 'exception';
}
