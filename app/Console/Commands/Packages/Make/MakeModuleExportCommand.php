<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleExportCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-export {name} {module} {--force}';

    protected $description = 'Create an Excel export inside a module.';

    protected string $folder = 'Exports';

    protected string $namespaceSegment = 'Exports';

    protected string $suffix = 'Export';

    protected string $kind = 'export';
}
