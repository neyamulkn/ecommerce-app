<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleImportCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-import {name} {module} {--force}';

    protected $description = 'Create an Excel import inside a module.';

    protected string $folder = 'Imports';

    protected string $namespaceSegment = 'Imports';

    protected string $suffix = 'Import';

    protected string $kind = 'import';
}
