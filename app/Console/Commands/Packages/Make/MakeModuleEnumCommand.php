<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleEnumCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-enum {name} {module} {--force}';

    protected $description = 'Create an enum inside a module.';

    protected string $folder = 'Enums';

    protected string $namespaceSegment = 'Enums';

    protected string $kind = 'enum';
}
